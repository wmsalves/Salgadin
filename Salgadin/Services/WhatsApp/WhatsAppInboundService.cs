using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Salgadin.Data;
using Salgadin.Exceptions;
using Salgadin.Models;

namespace Salgadin.Services.WhatsApp;

public enum WhatsAppInboundOutcome
{
    /// <summary>Mensagem sem id ou de numero invalido.</summary>
    Invalid,
    /// <summary>Mesmo id ja processado (reenvio da Meta): nada e feito nem respondido.</summary>
    Duplicate,
    /// <summary>Codigo de vinculo confirmado: numero ligado a conta.</summary>
    Linked,
    /// <summary>Parecia um codigo, mas expirou, ja foi usado ou nao existe.</summary>
    InvalidCode,
    /// <summary>Numero sem conta ligada.</summary>
    NotLinked,
    /// <summary>Gasto registrado.</summary>
    ExpenseCreated,
    /// <summary>Numero ligado, mas o texto nao virou um gasto.</summary>
    NotUnderstood,
}

public sealed record WhatsAppInboundResult(WhatsAppInboundOutcome Outcome, string? Reply, int? ExpenseId = null);

public interface IWhatsAppInboundService
{
    /// <summary>
    /// Trata uma mensagem de texto recebida (webhook real ou simulador): confirma
    /// codigo de vinculo ou registra o gasto. Devolve a resposta a enviar.
    /// </summary>
    Task<WhatsAppInboundResult> HandleTextAsync(string from, string messageId, string text, CancellationToken cancellationToken = default);
}

public class WhatsAppInboundService : IWhatsAppInboundService
{
    internal const string NotLinkedReply =
        "Oi! Este número ainda não está conectado ao Salgadin. " +
        "Entre no app, abra Conta → WhatsApp e toque em Conectar.";

    internal const string HelpExample = "Tente assim: café 7,50 ou uber 23,40 ontem.";

    private static readonly Regex LinkCodePattern = new(@"\bSALGADIN-\d{6}\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly CultureInfo PtBr = CultureInfo.GetCultureInfo("pt-BR");

    private readonly SalgadinContext _dbContext;
    private readonly IQuickExpenseService _quickExpenseService;
    private readonly ILogger<WhatsAppInboundService> _logger;

    public WhatsAppInboundService(
        SalgadinContext dbContext,
        IQuickExpenseService quickExpenseService,
        ILogger<WhatsAppInboundService> logger)
    {
        _dbContext = dbContext;
        _quickExpenseService = quickExpenseService;
        _logger = logger;
    }

    public async Task<WhatsAppInboundResult> HandleTextAsync(
        string from,
        string messageId,
        string text,
        CancellationToken cancellationToken = default)
    {
        var phone = WhatsAppIntegrationService.NormalizePhoneNumber(from);
        if (string.IsNullOrWhiteSpace(messageId) || phone is null)
        {
            return new(WhatsAppInboundOutcome.Invalid, "Não consegui identificar essa mensagem.");
        }

        var alreadyProcessed = await _dbContext.WhatsAppProcessedMessages
            .AsNoTracking()
            .AnyAsync(item => item.ProviderMessageId == messageId, cancellationToken);
        if (alreadyProcessed)
        {
            return new(WhatsAppInboundOutcome.Duplicate, null);
        }

        text = (text ?? string.Empty).Trim();

        var codeMatch = LinkCodePattern.Match(text);
        if (codeMatch.Success)
        {
            return await ConfirmLinkCodeAsync(codeMatch.Value.ToUpperInvariant(), phone, from, messageId, cancellationToken);
        }

        var account = await _dbContext.UserWhatsAppAccounts
            .AsNoTracking()
            .FirstOrDefaultAsync(
                item => item.PhoneNumber == phone && item.IsActive && item.VerifiedAt != null,
                cancellationToken);

        if (account is null)
        {
            _logger.LogInformation("WhatsApp message from unlinked phone {Phone}.", WhatsAppPhone.Mask(phone));
            return new(WhatsAppInboundOutcome.NotLinked, NotLinkedReply);
        }

        // Registra o id antes de criar o gasto: um reenvio simultaneo da Meta bate no
        // indice unico e nao cria um gasto duplicado.
        var processed = new WhatsAppProcessedMessage
        {
            ProviderMessageId = messageId,
            PhoneNumber = phone,
            UserId = account.UserId,
            ProcessedAt = DateTime.UtcNow,
        };
        if (!await TryClaimMessageAsync(processed, cancellationToken))
        {
            return new(WhatsAppInboundOutcome.Duplicate, null);
        }

        try
        {
            var expense = await _quickExpenseService.CreateFromTextForUserAsync(account.UserId, text);

            processed.ExpenseId = expense.Id;
            await _dbContext.SaveChangesAsync(cancellationToken);

            _logger.LogInformation(
                "WhatsApp expense {ExpenseId} created for user {UserId}.",
                expense.Id,
                account.UserId);

            var when = expense.Date.Date < DateTime.UtcNow.Date ? $" ({expense.Date:dd/MM})" : string.Empty;
            var category = string.IsNullOrWhiteSpace(expense.Category) ? string.Empty : $" em {expense.Category}";
            return new(
                WhatsAppInboundOutcome.ExpenseCreated,
                $"Pronto! {expense.Description} registrado: {FormatMoney(expense.Amount)}{category}{when}.",
                expense.Id);
        }
        catch (BadInputException ex)
        {
            // As mensagens do parser ja trazem um exemplo ("Escreva assim: café 7,50").
            return new(WhatsAppInboundOutcome.NotUnderstood, ex.Message);
        }
    }

    private async Task<WhatsAppInboundResult> ConfirmLinkCodeAsync(
        string code,
        string phone,
        string waId,
        string messageId,
        CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;
        var linkCode = await _dbContext.WhatsAppLinkCodes
            .FirstOrDefaultAsync(item => item.Code == code, cancellationToken);

        if (linkCode is null || linkCode.UsedAt.HasValue || linkCode.ExpiresAt <= now)
        {
            _logger.LogInformation("Invalid or expired WhatsApp link code from {Phone}.", WhatsAppPhone.Mask(phone));
            return new(
                WhatsAppInboundOutcome.InvalidCode,
                "Esse código expirou ou já foi usado. Gere um novo no app, em Conta → WhatsApp.");
        }

        var processed = new WhatsAppProcessedMessage
        {
            ProviderMessageId = messageId,
            PhoneNumber = phone,
            UserId = linkCode.UserId,
            ProcessedAt = now,
        };
        if (!await TryClaimMessageAsync(processed, cancellationToken))
        {
            return new(WhatsAppInboundOutcome.Duplicate, null);
        }

        // Um numero so pode estar ligado a uma conta, e uma conta a um numero.
        var activeLinks = await _dbContext.UserWhatsAppAccounts
            .Where(item => item.IsActive && (item.PhoneNumber == phone || item.UserId == linkCode.UserId))
            .ToListAsync(cancellationToken);
        foreach (var link in activeLinks)
        {
            link.IsActive = false;
            link.UpdatedAt = now;
        }

        var account = await _dbContext.UserWhatsAppAccounts
            .FirstOrDefaultAsync(item => item.UserId == linkCode.UserId, cancellationToken);
        if (account is null)
        {
            account = new UserWhatsAppAccount { UserId = linkCode.UserId, CreatedAt = now };
            _dbContext.UserWhatsAppAccounts.Add(account);
        }

        account.PhoneNumber = phone;
        account.WhatsAppId = waId;
        account.IsActive = true;
        account.VerifiedAt = now;
        account.UpdatedAt = now;
        linkCode.UsedAt = now;

        await _dbContext.SaveChangesAsync(cancellationToken);

        _logger.LogInformation(
            "WhatsApp phone {Phone} linked to user {UserId}.",
            WhatsAppPhone.Mask(phone),
            linkCode.UserId);

        return new(
            WhatsAppInboundOutcome.Linked,
            "Pronto, seu WhatsApp está conectado ao Salgadin! Agora é só mandar seus gastos. " + HelpExample);
    }

    private async Task<bool> TryClaimMessageAsync(WhatsAppProcessedMessage processed, CancellationToken cancellationToken)
    {
        _dbContext.WhatsAppProcessedMessages.Add(processed);
        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateException)
        {
            _dbContext.Entry(processed).State = EntityState.Detached;
            return false;
        }
    }

    private static string FormatMoney(decimal value) => value.ToString("C", PtBr);
}
