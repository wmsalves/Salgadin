using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Salgadin.Data;
using Salgadin.DTOs;
using Microsoft.Extensions.Options;
using Salgadin.Models;
using Salgadin.Services.WhatsApp;

namespace Salgadin.Services;

public interface IWhatsAppIntegrationService
{
    Task<WhatsAppLinkCodeResponseDto> GenerateLinkCodeAsync();
    Task<WhatsAppStatusResponseDto> GetStatusAsync();
    Task DisconnectAsync();
    Task<WhatsAppSimulationResult> SimulateIncomingMessageAsync(string from, string text, string messageId);
}

public sealed record WhatsAppSimulationResult(
    int StatusCode,
    string Reply,
    bool CreatedExpense = false,
    bool Duplicate = false);

public class WhatsAppIntegrationService : IWhatsAppIntegrationService
{
    private const int LinkCodeMinutes = 15;

    private readonly SalgadinContext _dbContext;
    private readonly IUserContextService _userContext;
    private readonly IWhatsAppInboundService _inboundService;
    private readonly WhatsAppOptions _options;
    private readonly ILogger<WhatsAppIntegrationService> _logger;

    public WhatsAppIntegrationService(
        SalgadinContext dbContext,
        IUserContextService userContext,
        IWhatsAppInboundService inboundService,
        IOptions<WhatsAppOptions> options,
        ILogger<WhatsAppIntegrationService> logger)
    {
        _dbContext = dbContext;
        _userContext = userContext;
        _inboundService = inboundService;
        _options = options.Value;
        _logger = logger;
    }

    /// <summary>
    /// Gera um codigo de uso unico. Nada e conectado aqui: o vinculo so e ativado
    /// quando o codigo chega pelo WhatsApp do proprio numero (prova de posse).
    /// </summary>
    public async Task<WhatsAppLinkCodeResponseDto> GenerateLinkCodeAsync()
    {
        var userId = _userContext.GetUserId();
        var now = DateTime.UtcNow;

        var pending = await _dbContext.WhatsAppLinkCodes
            .Where(item => item.UserId == userId && item.UsedAt == null && item.ExpiresAt > now)
            .ToListAsync();
        foreach (var old in pending)
        {
            // Codigos anteriores deixam de valer; so o mais recente conecta.
            old.ExpiresAt = now;
        }

        string code;
        do
        {
            code = $"SALGADIN-{RandomNumberGenerator.GetInt32(100000, 1000000)}";
        }
        while (await _dbContext.WhatsAppLinkCodes.AnyAsync(item => item.Code == code));

        var linkCode = new WhatsAppLinkCode
        {
            UserId = userId,
            Code = code,
            CreatedAt = now,
            ExpiresAt = now.AddMinutes(LinkCodeMinutes)
        };

        await _dbContext.WhatsAppLinkCodes.AddAsync(linkCode);
        await _dbContext.SaveChangesAsync();

        _logger.LogInformation("Generated WhatsApp link code for user {UserId}.", userId);

        var publicNumber = new string((_options.PublicNumber ?? string.Empty).Where(char.IsDigit).ToArray());
        return new WhatsAppLinkCodeResponseDto
        {
            Code = code,
            ExpiresAt = linkCode.ExpiresAt,
            WhatsAppNumber = string.IsNullOrEmpty(publicNumber) ? null : publicNumber
        };
    }

    public async Task<WhatsAppStatusResponseDto> GetStatusAsync()
    {
        var userId = _userContext.GetUserId();
        var account = await _dbContext.UserWhatsAppAccounts
            .AsNoTracking()
            .FirstOrDefaultAsync(item => item.UserId == userId && item.IsActive && item.VerifiedAt != null);

        return new WhatsAppStatusResponseDto
        {
            Connected = account is not null,
            PhoneNumber = account?.PhoneNumber
        };
    }

    public async Task DisconnectAsync()
    {
        var userId = _userContext.GetUserId();
        var accounts = await _dbContext.UserWhatsAppAccounts
            .Where(item => item.UserId == userId && item.IsActive)
            .ToListAsync();

        foreach (var account in accounts)
        {
            account.IsActive = false;
            account.UpdatedAt = DateTime.UtcNow;
        }

        await _dbContext.SaveChangesAsync();
        _logger.LogInformation("Disconnected WhatsApp account for user {UserId}.", userId);
    }

    /// <summary>
    /// Simulador de desenvolvimento: passa pelo mesmo fluxo do webhook real,
    /// inclusive a confirmacao do codigo de vinculo.
    /// </summary>
    public async Task<WhatsAppSimulationResult> SimulateIncomingMessageAsync(string from, string text, string messageId)
    {
        var result = await _inboundService.HandleTextAsync(from, messageId, text);

        return result.Outcome switch
        {
            WhatsAppInboundOutcome.Duplicate => new WhatsAppSimulationResult(
                StatusCodes.Status200OK,
                "Mensagem ja processada. Nenhuma despesa duplicada foi criada.",
                Duplicate: true),
            WhatsAppInboundOutcome.ExpenseCreated => new WhatsAppSimulationResult(
                StatusCodes.Status200OK, result.Reply ?? string.Empty, CreatedExpense: true),
            WhatsAppInboundOutcome.Linked => new WhatsAppSimulationResult(StatusCodes.Status200OK, result.Reply ?? string.Empty),
            WhatsAppInboundOutcome.NotLinked => new WhatsAppSimulationResult(StatusCodes.Status404NotFound, result.Reply ?? string.Empty),
            _ => new WhatsAppSimulationResult(StatusCodes.Status400BadRequest, result.Reply ?? string.Empty),
        };
    }

    public static string? NormalizePhoneNumber(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var digits = new string(value.Where(char.IsDigit).ToArray());

        if (digits.Length == 11)
        {
            digits = $"55{digits}";
        }

        if (digits.Length < 10 || digits.Length > 15)
        {
            return null;
        }

        return $"+{digits}";
    }
}
