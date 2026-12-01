using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using Salgadin.DTOs;
using Salgadin.Services.WhatsApp;

namespace Salgadin.Controllers;

/// <summary>
/// Webhook publico da WhatsApp Cloud API (Meta). Sem JWT: a autenticidade vem da
/// assinatura X-Hub-Signature-256. Fica desligado ate WhatsApp__Enabled=true.
/// </summary>
[ApiController]
[Route("api/whatsapp/webhook")]
[AllowAnonymous]
[EnableRateLimiting("WhatsAppWebhookPolicy")]
public class WhatsAppWebhookController : ControllerBase
{
    private const int MaxBodyBytes = 256 * 1024;
    private static readonly TimeSpan NotLinkedReplyInterval = TimeSpan.FromHours(24);

    private readonly IWhatsAppInboundService _inboundService;
    private readonly IWhatsAppSender _sender;
    private readonly IMemoryCache _cache;
    private readonly WhatsAppOptions _options;
    private readonly ILogger<WhatsAppWebhookController> _logger;

    public WhatsAppWebhookController(
        IWhatsAppInboundService inboundService,
        IWhatsAppSender sender,
        IMemoryCache cache,
        IOptions<WhatsAppOptions> options,
        ILogger<WhatsAppWebhookController> logger)
    {
        _inboundService = inboundService;
        _sender = sender;
        _cache = cache;
        _options = options.Value;
        _logger = logger;
    }

    /// <summary>Verificacao feita pela Meta ao cadastrar a URL do webhook.</summary>
    [HttpGet]
    public IActionResult Verify(
        [FromQuery(Name = "hub.mode")] string? mode,
        [FromQuery(Name = "hub.verify_token")] string? verifyToken,
        [FromQuery(Name = "hub.challenge")] string? challenge)
    {
        if (!_options.Enabled)
        {
            return NotFound();
        }

        if (mode == "subscribe" &&
            !string.IsNullOrEmpty(challenge) &&
            WhatsAppWebhookSignature.TokenMatches(verifyToken, _options.Meta.VerifyToken))
        {
            return Content(challenge, "text/plain");
        }

        _logger.LogWarning("WhatsApp webhook verification rejected.");
        return StatusCode(StatusCodes.Status403Forbidden);
    }

    [HttpPost]
    [RequestSizeLimit(MaxBodyBytes)]
    public async Task<IActionResult> Receive(CancellationToken cancellationToken)
    {
        if (!_options.Enabled)
        {
            return NotFound();
        }

        // A assinatura e calculada sobre o corpo bruto, entao ele e lido antes de qualquer desserializacao.
        byte[] body;
        using (var buffer = new MemoryStream())
        {
            await Request.Body.CopyToAsync(buffer, cancellationToken);
            body = buffer.ToArray();
        }

        var signature = Request.Headers["X-Hub-Signature-256"].ToString();
        if (!WhatsAppWebhookSignature.IsValid(body, signature, _options.Meta.AppSecret))
        {
            _logger.LogWarning("WhatsApp webhook rejected: invalid signature.");
            return Unauthorized();
        }

        WhatsAppWebhookPayload? payload;
        try
        {
            payload = JsonSerializer.Deserialize<WhatsAppWebhookPayload>(body);
        }
        catch (JsonException)
        {
            _logger.LogWarning("WhatsApp webhook ignored: malformed JSON.");
            return Ok();
        }

        foreach (var value in payload?.Entry.SelectMany(entry => entry.Changes)
                     .Where(change => change.Field == "messages")
                     .Select(change => change.Value)
                     .OfType<WhatsAppWebhookValue>() ?? [])
        {
            // Ignora eventos de outro numero da mesma conta Meta.
            if (!string.IsNullOrEmpty(_options.Meta.PhoneNumberId) &&
                value.Metadata?.PhoneNumberId != _options.Meta.PhoneNumberId)
            {
                continue;
            }

            foreach (var message in value.Messages)
            {
                await HandleMessageAsync(message, cancellationToken);
            }
        }

        // Status de entrega (statuses) e outros campos chegam aqui tambem e sao ignorados.
        return Ok();
    }

    private async Task HandleMessageAsync(WhatsAppWebhookMessage message, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(message.From) || string.IsNullOrWhiteSpace(message.Id))
        {
            return;
        }

        if (message.Type != "text" || string.IsNullOrWhiteSpace(message.Text?.Body))
        {
            await _sender.SendTextAsync(
                message.From,
                "Por enquanto eu só entendo texto. " + WhatsAppInboundService.HelpExample,
                cancellationToken);
            return;
        }

        await _sender.MarkReadAsync(message.Id, cancellationToken);

        var result = await _inboundService.HandleTextAsync(message.From, message.Id, message.Text.Body, cancellationToken);
        if (result.Reply is null)
        {
            return;
        }

        // Numero desconhecido recebe a explicacao no maximo uma vez por dia.
        if (result.Outcome == WhatsAppInboundOutcome.NotLinked)
        {
            var key = $"wa-not-linked:{message.From}";
            if (_cache.TryGetValue(key, out _))
            {
                return;
            }
            _cache.Set(key, true, NotLinkedReplyInterval);
        }

        await _sender.SendTextAsync(message.From, result.Reply, cancellationToken);
    }
}
