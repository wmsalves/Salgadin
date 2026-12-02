using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.Extensions.Options;

namespace Salgadin.Services.WhatsApp;

public interface IWhatsAppSender
{
    /// <summary>Envia uma mensagem de texto para o numero (wa_id) que escreveu.</summary>
    Task SendTextAsync(string to, string text, CancellationToken cancellationToken = default);

    /// <summary>Marca a mensagem recebida como lida e mostra "digitando..." ate a resposta.</summary>
    Task MarkReadAsync(string messageId, CancellationToken cancellationToken = default);
}

/// <summary>Envio real pela WhatsApp Cloud API (Graph API da Meta).</summary>
public sealed class MetaWhatsAppSender : IWhatsAppSender
{
    private readonly HttpClient _httpClient;
    private readonly WhatsAppOptions _options;
    private readonly ILogger<MetaWhatsAppSender> _logger;

    public MetaWhatsAppSender(HttpClient httpClient, IOptions<WhatsAppOptions> options, ILogger<MetaWhatsAppSender> logger)
    {
        _httpClient = httpClient;
        _options = options.Value;
        _logger = logger;
    }

    public Task SendTextAsync(string to, string text, CancellationToken cancellationToken = default) =>
        PostAsync(new
        {
            messaging_product = "whatsapp",
            recipient_type = "individual",
            to,
            type = "text",
            text = new { preview_url = false, body = text },
        }, "send", cancellationToken);

    public Task MarkReadAsync(string messageId, CancellationToken cancellationToken = default) =>
        PostAsync(new
        {
            messaging_product = "whatsapp",
            status = "read",
            message_id = messageId,
            typing_indicator = new { type = "text" },
        }, "mark-read", cancellationToken);

    private async Task PostAsync(object payload, string operation, CancellationToken cancellationToken)
    {
        if (!_options.CanSend)
        {
            _logger.LogWarning("WhatsApp {Operation} skipped: Meta credentials are not configured.", operation);
            return;
        }

        var url = $"https://graph.facebook.com/{_options.Meta.GraphApiVersion}/{_options.Meta.PhoneNumberId}/messages";
        using var request = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = JsonContent.Create(payload),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.Meta.AccessToken);

        using var response = await _httpClient.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            // Nao loga o corpo enviado (tem o texto da conversa); so o status da Meta.
            _logger.LogWarning(
                "WhatsApp {Operation} failed with status {StatusCode}.",
                operation,
                (int)response.StatusCode);
        }
    }
}

/// <summary>
/// Usado quando as credenciais da Meta nao estao configuradas (desenvolvimento e testes):
/// nao envia nada, so registra que haveria uma resposta.
/// </summary>
public sealed class LoggingWhatsAppSender : IWhatsAppSender
{
    private readonly ILogger<LoggingWhatsAppSender> _logger;

    public LoggingWhatsAppSender(ILogger<LoggingWhatsAppSender> logger)
    {
        _logger = logger;
    }

    public Task SendTextAsync(string to, string text, CancellationToken cancellationToken = default)
    {
        _logger.LogInformation("WhatsApp reply (not sent) to {Phone}: {Length} chars.", WhatsAppPhone.Mask(to), text.Length);
        return Task.CompletedTask;
    }

    public Task MarkReadAsync(string messageId, CancellationToken cancellationToken = default) => Task.CompletedTask;
}
