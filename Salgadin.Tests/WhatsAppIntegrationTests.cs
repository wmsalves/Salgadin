using AutoMapper;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Salgadin.Data;
using Salgadin.DTOs;
using Salgadin.Mappings;
using Salgadin.Models;
using Salgadin.Repositories;
using Microsoft.Extensions.Options;
using Salgadin.Services;
using Salgadin.Services.WhatsApp;
using Xunit;

namespace Salgadin.Tests;

public class WhatsAppIntegrationTests
{
    [Fact]
    public void Parser_ParsesAdicionarExpenseMessage()
    {
        var parser = new WhatsAppExpenseMessageParser();

        var result = parser.Parse("Adicionar 50 em almoço");

        Assert.True(result.IsSuccess);
        Assert.Equal(50m, result.Amount);
        Assert.Equal("Alimentacao", result.InferredCategoryName);
        Assert.Equal("almoço", result.Description);
        Assert.Equal(DateTimeKind.Utc, result.Date.Kind);
    }

    [Fact]
    public void Parser_ParsesBrazilianDecimalComma()
    {
        var parser = new WhatsAppExpenseMessageParser();

        var result = parser.Parse("Mercado 89,90");

        Assert.True(result.IsSuccess);
        Assert.Equal(89.90m, result.Amount);
        Assert.Equal("Mercado", result.Description);
        Assert.Equal("Alimentacao", result.InferredCategoryName);
    }

    [Theory]
    [InlineData("coxinha 8")]
    [InlineData("pastel 12")]
    [InlineData("Açaí 18,50")]
    public void Parser_InfersFoodForSnacks(string message)
    {
        var parser = new WhatsAppExpenseMessageParser();

        var result = parser.Parse(message);

        Assert.True(result.IsSuccess);
        Assert.Equal("Alimentacao", result.InferredCategoryName);
    }

    [Fact]
    public void Parser_ReturnsFriendlyError_WhenAmountIsMissing()
    {
        var parser = new WhatsAppExpenseMessageParser();

        var result = parser.Parse("gastei com uber");

        Assert.False(result.IsSuccess);
        Assert.Contains("valor", result.ErrorMessage, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Parser_ReturnsFriendlyError_WhenDescriptionIsMissing()
    {
        var parser = new WhatsAppExpenseMessageParser();

        var result = parser.Parse("Adicionar 50 reais");

        Assert.False(result.IsSuccess);
        Assert.Contains("o que foi", result.ErrorMessage, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task SimulateIncomingMessage_DoesNotDuplicateProcessedMessage()
    {
        await using var context = CreateContext();
        SeedLinkedUser(context);
        var service = CreateService(context);

        var first = await service.SimulateIncomingMessageAsync(
            "+5531999999999",
            "Adicionar 50 em almoco",
            "test-001");
        var second = await service.SimulateIncomingMessageAsync(
            "+5531999999999",
            "Adicionar 50 em almoco",
            "test-001");

        Assert.True(first.CreatedExpense);
        Assert.True(second.Duplicate);
        Assert.Equal(1, await context.Expenses.CountAsync());
    }

    [Fact]
    public async Task SimulateIncomingMessage_RejectsUnlinkedPhone()
    {
        await using var context = CreateContext();
        SeedUserAndCategory(context);
        var service = CreateService(context);

        var result = await service.SimulateIncomingMessageAsync(
            "+5531888888888",
            "Adicionar 50 em almoco",
            "test-002");

        Assert.Equal(StatusCodes.Status404NotFound, result.StatusCode);
        Assert.Empty(context.Expenses);
    }

    [Fact]
    public async Task SimulateIncomingMessage_CreatesExpenseForLinkedUser()
    {
        await using var context = CreateContext();
        SeedLinkedUser(context);
        var service = CreateService(context);

        var result = await service.SimulateIncomingMessageAsync(
            "+5531999999999",
            "Gastei 25 com Uber",
            "test-003");

        var expense = await context.Expenses.SingleAsync();
        Assert.True(result.CreatedExpense);
        Assert.Equal(25m, expense.Amount);
        Assert.Equal("Uber", expense.Description);
        Assert.Equal(1, expense.UserId);
    }

    [Fact]
    public async Task SimulateIncomingMessage_StoresCreatedExpenseId()
    {
        await using var context = CreateContext();
        SeedLinkedUser(context);
        var service = CreateService(context);

        await service.SimulateIncomingMessageAsync("+5531999999999", "café 7,50", "test-004");

        var processed = await context.WhatsAppProcessedMessages.SingleAsync();
        var expense = await context.Expenses.SingleAsync();
        Assert.Equal(expense.Id, processed.ExpenseId);
        Assert.Equal("Alimentacao", (await context.Categories.FindAsync(expense.CategoryId))!.Name);
    }

    [Fact]
    public async Task SimulateIncomingMessage_TextWithoutAmount_IsNotUnderstood()
    {
        await using var context = CreateContext();
        SeedLinkedUser(context);
        var inbound = CreateInbound(context);

        var result = await inbound.HandleTextAsync("+5531999999999", "test-005", "oi tudo bem?");

        Assert.Equal(WhatsAppInboundOutcome.NotUnderstood, result.Outcome);
        Assert.Contains("café 7,50", result.Reply);
        Assert.Empty(context.Expenses);
    }

    [Fact]
    public async Task GenerateLinkCode_DoesNotConnectAnything_AndReturnsPublicNumber()
    {
        await using var context = CreateContext();
        SeedUserAndCategory(context);
        var service = CreateService(context, publicNumber: "+55 (31) 3000-0000");

        var code = await service.GenerateLinkCodeAsync();
        var status = await service.GetStatusAsync();

        Assert.Matches(@"^SALGADIN-\d{6}$", code.Code);
        Assert.Equal("553130000000", code.WhatsAppNumber);
        Assert.False(status.Connected);
        Assert.Empty(context.UserWhatsAppAccounts);
    }

    [Fact]
    public async Task GenerateLinkCode_ExpiresPreviousCodes()
    {
        await using var context = CreateContext();
        SeedUserAndCategory(context);
        var service = CreateService(context);

        var first = await service.GenerateLinkCodeAsync();
        await service.GenerateLinkCodeAsync();

        var result = await CreateInbound(context).HandleTextAsync("5531977776666", "wamid.old", first.Code);

        Assert.Equal(WhatsAppInboundOutcome.InvalidCode, result.Outcome);
    }

    [Fact]
    public async Task LinkCode_SentFromWhatsApp_ConnectsTheSendingPhone()
    {
        await using var context = CreateContext();
        SeedUserAndCategory(context);
        var service = CreateService(context);
        var code = await service.GenerateLinkCodeAsync();

        // A Meta envia o numero so com digitos (wa_id).
        var linked = await CreateInbound(context).HandleTextAsync("5531977776666", "wamid.link", "Oi! " + code.Code.ToLowerInvariant());
        var status = await service.GetStatusAsync();
        var expense = await CreateInbound(context).HandleTextAsync("5531977776666", "wamid.exp", "uber 23,40");

        Assert.Equal(WhatsAppInboundOutcome.Linked, linked.Outcome);
        Assert.True(status.Connected);
        Assert.Equal("+5531977776666", status.PhoneNumber);
        Assert.Equal(WhatsAppInboundOutcome.ExpenseCreated, expense.Outcome);
        Assert.NotNull((await context.WhatsAppLinkCodes.SingleAsync()).UsedAt);
    }

    [Fact]
    public async Task LinkCode_CannotBeUsedTwice()
    {
        await using var context = CreateContext();
        SeedUserAndCategory(context);
        var code = await CreateService(context).GenerateLinkCodeAsync();

        await CreateInbound(context).HandleTextAsync("5531977776666", "wamid.1", code.Code);
        var second = await CreateInbound(context).HandleTextAsync("5531955554444", "wamid.2", code.Code);

        Assert.Equal(WhatsAppInboundOutcome.InvalidCode, second.Outcome);
        Assert.Equal("+5531977776666", (await context.UserWhatsAppAccounts.SingleAsync(a => a.IsActive)).PhoneNumber);
    }

    [Fact]
    public async Task LinkCode_Expired_IsRejected()
    {
        await using var context = CreateContext();
        SeedUserAndCategory(context);
        context.WhatsAppLinkCodes.Add(new WhatsAppLinkCode
        {
            UserId = 1,
            Code = "SALGADIN-123456",
            CreatedAt = DateTime.UtcNow.AddMinutes(-30),
            ExpiresAt = DateTime.UtcNow.AddMinutes(-15)
        });
        await context.SaveChangesAsync();

        var result = await CreateInbound(context).HandleTextAsync("5531977776666", "wamid.exp", "SALGADIN-123456");

        Assert.Equal(WhatsAppInboundOutcome.InvalidCode, result.Outcome);
        Assert.Empty(context.UserWhatsAppAccounts);
    }

    [Fact]
    public async Task LinkCode_MovesPhoneAwayFromPreviousAccount()
    {
        await using var context = CreateContext();
        SeedLinkedUser(context);
        context.Users.Add(new User { Id = 2, Name = "Outra", Username = "outra@example.com", PasswordHash = [1], PasswordSalt = [1] });
        context.WhatsAppLinkCodes.Add(new WhatsAppLinkCode
        {
            UserId = 2,
            Code = "SALGADIN-654321",
            CreatedAt = DateTime.UtcNow,
            ExpiresAt = DateTime.UtcNow.AddMinutes(15)
        });
        await context.SaveChangesAsync();

        var result = await CreateInbound(context).HandleTextAsync("5531999999999", "wamid.move", "SALGADIN-654321");

        Assert.Equal(WhatsAppInboundOutcome.Linked, result.Outcome);
        var active = await context.UserWhatsAppAccounts.Where(a => a.IsActive).ToListAsync();
        Assert.Single(active);
        Assert.Equal(2, active[0].UserId);
    }

    [Fact]
    public async Task UnverifiedAccount_IsTreatedAsNotLinked()
    {
        await using var context = CreateContext();
        SeedUserAndCategory(context);
        // Vinculo antigo, criado antes da confirmacao pelo WhatsApp.
        context.UserWhatsAppAccounts.Add(new UserWhatsAppAccount
        {
            UserId = 1,
            PhoneNumber = "+5531999999999",
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        });
        await context.SaveChangesAsync();

        var result = await CreateInbound(context).HandleTextAsync("5531999999999", "wamid.old-link", "café 7,50");
        var status = await CreateService(context).GetStatusAsync();

        Assert.Equal(WhatsAppInboundOutcome.NotLinked, result.Outcome);
        Assert.False(status.Connected);
        Assert.Empty(context.Expenses);
    }

    private static WhatsAppIntegrationService CreateService(SalgadinContext context, string? publicNumber = null)
    {
        var inbound = CreateInbound(context);
        return new WhatsAppIntegrationService(
            context,
            new FakeUserContextService(),
            inbound,
            Options.Create(new WhatsAppOptions { PublicNumber = publicNumber }),
            NullLogger<WhatsAppIntegrationService>.Instance);
    }

    internal static WhatsAppInboundService CreateInbound(SalgadinContext context)
    {
        var unitOfWork = new UnitOfWork(context);
        var mapper = new MapperConfiguration(
                cfg => cfg.AddProfile<AutoMapperProfile>(),
                NullLoggerFactory.Instance)
            .CreateMapper();
        var userContext = new FakeUserContextService();
        var expenseService = new ExpenseService(
            unitOfWork,
            mapper,
            userContext,
            new FakeNotificationService());
        var quick = new QuickExpenseService(unitOfWork, userContext, new WhatsAppExpenseMessageParser(), expenseService);

        return new WhatsAppInboundService(context, quick, NullLogger<WhatsAppInboundService>.Instance);
    }

    internal static SalgadinContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<SalgadinContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        return new SalgadinContext(options);
    }

    internal static void SeedLinkedUser(SalgadinContext context)
    {
        SeedUserAndCategory(context);
        context.UserWhatsAppAccounts.Add(new UserWhatsAppAccount
        {
            Id = 1,
            UserId = 1,
            PhoneNumber = "+5531999999999",
            IsActive = true,
            VerifiedAt = DateTime.UtcNow,
            CreatedAt = DateTime.UtcNow
        });
        context.SaveChanges();
    }

    internal static void SeedUserAndCategory(SalgadinContext context)
    {
        context.Users.Add(new User
        {
            Id = 1,
            Name = "Wemerson",
            Username = "wemerson@example.com",
            PhoneNumber = "(31) 99999-9999",
            PasswordHash = [1],
            PasswordSalt = [1]
        });
        context.Categories.AddRange(
            new Category
            {
                Id = 1,
                Name = "Alimentacao",
                UserId = 1
            },
            new Category
            {
                Id = 2,
                Name = "Transporte",
                UserId = 1
            },
            new Category
            {
                Id = 3,
                Name = "Outros",
                UserId = 1
            });
        context.SaveChanges();
    }

    internal sealed class FakeUserContextService : IUserContextService
    {
        public int GetUserId() => 1;
    }

    internal sealed class FakeNotificationService : INotificationService
    {
        public Task<IEnumerable<GoalAlertDto>> GetAlertsAsync(int year, int month) =>
            Task.FromResult<IEnumerable<GoalAlertDto>>([]);

        public Task<IEnumerable<NotificationDto>> GetNotificationsAsync(bool unreadOnly = false) =>
            Task.FromResult<IEnumerable<NotificationDto>>([]);

        public Task<NotificationPreferenceDto> GetPreferencesAsync() =>
            Task.FromResult(new NotificationPreferenceDto());

        public Task<int> MarkAllAsReadAsync() => Task.FromResult(0);

        public Task MarkAsReadAsync(int id) => Task.CompletedTask;

        public Task<NotificationPreferenceDto> UpsertPreferencesAsync(UpdateNotificationPreferenceDto dto) =>
            Task.FromResult(new NotificationPreferenceDto());

        public Task<IEnumerable<NotificationDto>> GenerateGoalNotificationsAsync(DateTime referenceDateUtc) =>
            Task.FromResult<IEnumerable<NotificationDto>>([]);
    }
}
