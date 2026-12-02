using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Salgadin.Controllers;
using Salgadin.Data;
using Salgadin.Models;
using Salgadin.Services.WhatsApp;
using Xunit;

namespace Salgadin.Tests;

public class WhatsAppWebhookTests
{
    private const string AppSecret = "test-app-secret";
    private const string VerifyToken = "test-verify-token";
    private const string PhoneNumberId = "1234567890";

    // ---------- Assinatura ----------

    [Fact]
    public void Signature_AcceptsHmacOfRawBody()
    {
        var body = Encoding.UTF8.GetBytes("{\"object\":\"whatsapp_business_account\"}");

        Assert.True(WhatsAppWebhookSignature.IsValid(body, Sign(body), AppSecret));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("sha256=nao-e-hex")]
    [InlineData("sha1=abcdef")]
    [InlineData("sha256=00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff")]
    public void Signature_RejectsMissingOrWrongHeader(string? header)
    {
        var body = Encoding.UTF8.GetBytes("{}");

        Assert.False(WhatsAppWebhookSignature.IsValid(body, header, AppSecret));
    }

    [Fact]
    public void Signature_RejectsWhenSecretIsNotConfigured()
    {
        var body = Encoding.UTF8.GetBytes("{}");

        Assert.False(WhatsAppWebhookSignature.IsValid(body, Sign(body), appSecret: null));
    }

    [Fact]
    public void Signature_RejectsTamperedBody()
    {
        var body = Encoding.UTF8.GetBytes("{\"a\":1}");
        var signature = Sign(body);

        Assert.False(WhatsAppWebhookSignature.IsValid(Encoding.UTF8.GetBytes("{\"a\":2}"), signature, AppSecret));
    }

    // ---------- Verificacao (GET) ----------

    [Fact]
    public void Verify_ReturnsChallenge_WhenTokenMatches()
    {
        var (controller, _, _) = CreateController();

        var result = controller.Verify("subscribe", VerifyToken, "1158201444");

        var content = Assert.IsType<ContentResult>(result);
        Assert.Equal("1158201444", content.Content);
    }

    [Fact]
    public void Verify_Forbids_WhenTokenIsWrong()
    {
        var (controller, _, _) = CreateController();

        var result = controller.Verify("subscribe", "outro-token", "1158201444");

        Assert.Equal(StatusCodes.Status403Forbidden, Assert.IsType<StatusCodeResult>(result).StatusCode);
    }

    [Fact]
    public async Task Webhook_IsHidden_WhenDisabled()
    {
        var (controller, sender, _) = CreateController(enabled: false);
        SetBody(controller, TextPayload("5531999999999", "wamid.1", "café 7,50"));

        Assert.IsType<NotFoundResult>(controller.Verify("subscribe", VerifyToken, "1"));
        Assert.IsType<NotFoundResult>(await controller.Receive(CancellationToken.None));
        Assert.Empty(sender.Sent);
    }

    // ---------- Mensagens (POST) ----------

    [Fact]
    public async Task Receive_RejectsInvalidSignature_WithoutProcessing()
    {
        var (controller, sender, context) = CreateController();
        WhatsAppIntegrationTests.SeedLinkedUser(context);
        SetBody(controller, TextPayload("5531999999999", "wamid.1", "café 7,50"), signature: "sha256=00");

        var result = await controller.Receive(CancellationToken.None);

        Assert.IsType<UnauthorizedResult>(result);
        Assert.Empty(context.Expenses);
        Assert.Empty(sender.Sent);
    }

    [Fact]
    public async Task Receive_TextFromLinkedPhone_CreatesExpenseAndReplies()
    {
        var (controller, sender, context) = CreateController();
        WhatsAppIntegrationTests.SeedLinkedUser(context);
        SetBody(controller, TextPayload("5531999999999", "wamid.abc", "café 7,50"));

        var result = await controller.Receive(CancellationToken.None);

        Assert.IsType<OkResult>(result);
        var expense = Assert.Single(context.Expenses);
        Assert.Equal(7.50m, expense.Amount);
        var reply = Assert.Single(sender.Sent);
        Assert.Equal("5531999999999", reply.To);
        Assert.Contains("Café registrado", reply.Text);
        Assert.Contains("wamid.abc", sender.Read);
    }

    [Fact]
    public async Task Receive_SameMessageTwice_CreatesOneExpenseAndRepliesOnce()
    {
        var (controller, sender, context) = CreateController();
        WhatsAppIntegrationTests.SeedLinkedUser(context);
        var payload = TextPayload("5531999999999", "wamid.dup", "café 7,50");

        SetBody(controller, payload);
        await controller.Receive(CancellationToken.None);
        SetBody(controller, payload);
        await controller.Receive(CancellationToken.None);

        Assert.Single(context.Expenses);
        Assert.Single(sender.Sent);
    }

    [Fact]
    public async Task Receive_UnlinkedPhone_GetsInstructionsOncePerDay()
    {
        var (controller, sender, context) = CreateController();
        WhatsAppIntegrationTests.SeedUserAndCategory(context);

        SetBody(controller, TextPayload("5531911112222", "wamid.u1", "café 7,50"));
        await controller.Receive(CancellationToken.None);
        SetBody(controller, TextPayload("5531911112222", "wamid.u2", "uber 20"));
        await controller.Receive(CancellationToken.None);

        var reply = Assert.Single(sender.Sent);
        Assert.Contains("Conta → WhatsApp", reply.Text);
        Assert.Empty(context.Expenses);
    }

    [Fact]
    public async Task Receive_NonTextMessage_AsksForText()
    {
        var (controller, sender, _) = CreateController();
        SetBody(controller, $$$"""
            {"object":"whatsapp_business_account","entry":[{"changes":[{"field":"messages","value":{
              "metadata":{"phone_number_id":"{{{PhoneNumberId}}}"},
              "messages":[{"from":"5531999999999","id":"wamid.audio","type":"audio","audio":{"id":"1"}}]}}]}]}
            """);

        await controller.Receive(CancellationToken.None);

        Assert.Contains("só entendo texto", Assert.Single(sender.Sent).Text);
    }

    [Fact]
    public async Task Receive_IgnoresOtherPhoneNumberIdAndStatusEvents()
    {
        var (controller, sender, context) = CreateController();
        WhatsAppIntegrationTests.SeedLinkedUser(context);
        SetBody(controller, TextPayload("5531999999999", "wamid.other", "café 7,50", phoneNumberId: "999"));
        await controller.Receive(CancellationToken.None);

        SetBody(controller, $$$"""
            {"object":"whatsapp_business_account","entry":[{"changes":[{"field":"messages","value":{
              "metadata":{"phone_number_id":"{{{PhoneNumberId}}}"},
              "statuses":[{"id":"wamid.x","status":"delivered"}]}}]}]}
            """);
        var result = await controller.Receive(CancellationToken.None);

        Assert.IsType<OkResult>(result);
        Assert.Empty(context.Expenses);
        Assert.Empty(sender.Sent);
    }

    // ---------- Helpers ----------

    private static (WhatsAppWebhookController Controller, FakeSender Sender, SalgadinContext Context) CreateController(bool enabled = true)
    {
        var context = WhatsAppIntegrationTests.CreateContext();
        var sender = new FakeSender();
        var options = Options.Create(new WhatsAppOptions
        {
            Enabled = enabled,
            Meta = new WhatsAppOptions.MetaOptions
            {
                AppSecret = AppSecret,
                VerifyToken = VerifyToken,
                PhoneNumberId = PhoneNumberId,
            },
        });

        var controller = new WhatsAppWebhookController(
            WhatsAppIntegrationTests.CreateInbound(context),
            sender,
            new MemoryCache(new MemoryCacheOptions()),
            options,
            NullLogger<WhatsAppWebhookController>.Instance)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() },
        };

        return (controller, sender, context);
    }

    private static string TextPayload(string from, string id, string text, string phoneNumberId = PhoneNumberId) => $$$"""
        {"object":"whatsapp_business_account","entry":[{"id":"WABA","changes":[{"field":"messages","value":{
          "messaging_product":"whatsapp",
          "metadata":{"display_phone_number":"5531300000000","phone_number_id":"{{{phoneNumberId}}}"},
          "contacts":[{"profile":{"name":"Teste"},"wa_id":"{{{from}}}"}],
          "messages":[{"from":"{{{from}}}","id":"{{{id}}}","timestamp":"1764590000","type":"text","text":{"body":"{{{text}}}"}}]}}]}]}
        """;

    private static void SetBody(ControllerBase controller, string json, string? signature = null)
    {
        var body = Encoding.UTF8.GetBytes(json);
        var http = new DefaultHttpContext();
        http.Request.Body = new MemoryStream(body);
        http.Request.Headers["X-Hub-Signature-256"] = signature ?? Sign(body);
        controller.ControllerContext = new ControllerContext { HttpContext = http };
    }

    private static string Sign(byte[] body) =>
        "sha256=" + Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(AppSecret), body)).ToLowerInvariant();

    private sealed class FakeSender : IWhatsAppSender
    {
        public List<(string To, string Text)> Sent { get; } = [];
        public List<string> Read { get; } = [];

        public Task SendTextAsync(string to, string text, CancellationToken cancellationToken = default)
        {
            Sent.Add((to, text));
            return Task.CompletedTask;
        }

        public Task MarkReadAsync(string messageId, CancellationToken cancellationToken = default)
        {
            Read.Add(messageId);
            return Task.CompletedTask;
        }
    }
}
