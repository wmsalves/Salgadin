using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using Salgadin.Exceptions;
using Salgadin.Models;

namespace Salgadin.Services;

public class PasswordResetLinkSender : IPasswordResetLinkSender
{
    private readonly IConfiguration _configuration;
    private readonly IHostEnvironment _environment;
    private readonly ILogger<PasswordResetLinkSender> _logger;

    public PasswordResetLinkSender(
        IConfiguration configuration,
        IHostEnvironment environment,
        ILogger<PasswordResetLinkSender> logger)
    {
        _configuration = configuration;
        _environment = environment;
        _logger = logger;
    }

    public bool CanSendPasswordResetLinks
    {
        get
        {
            if (_environment.IsDevelopment())
            {
                return true;
            }

            return !string.IsNullOrWhiteSpace(GetBaseUrl())
                && !string.IsNullOrWhiteSpace(_configuration["PasswordReset:Smtp:Host"])
                && !string.IsNullOrWhiteSpace(_configuration["PasswordReset:FromEmail"]);
        }
    }

    public async Task SendAsync(User user, string token, int expiresInMinutes, CancellationToken cancellationToken = default)
    {
        var resetLink = BuildLink($"/reset-password?token={Uri.EscapeDataString(token)}");

        if (_environment.IsDevelopment())
        {
            // So em desenvolvimento: o link aparece no log para testar sem SMTP.
            _logger.LogInformation(
                "Password reset link generated for user {UserId}: {ResetLink}",
                user.Id,
                resetLink);
            return;
        }

        var expiry = expiresInMinutes >= 60 && expiresInMinutes % 60 == 0
            ? (expiresInMinutes == 60 ? "1 hora" : $"{expiresInMinutes / 60} horas")
            : $"{expiresInMinutes} minutos";

        var text =
            Greeting(user) + Environment.NewLine + Environment.NewLine +
            "Recebemos um pedido para redefinir a senha da sua conta no Salgadin." + Environment.NewLine + Environment.NewLine +
            $"Use este link para criar uma nova senha (válido por {expiry}):" + Environment.NewLine +
            resetLink + Environment.NewLine + Environment.NewLine +
            "Se você não pediu essa alteração, pode ignorar este email. Sua senha continua a mesma.";

        var html = BuildHtml(
            preheader: $"Crie uma nova senha. O link vale por {expiry}.",
            title: "Redefinir sua senha",
            paragraphs:
            [
                WebUtility.HtmlEncode(Greeting(user)),
                "Recebemos um pedido para redefinir a senha da sua conta no Salgadin.",
            ],
            buttonLabel: "Criar nova senha",
            buttonUrl: resetLink,
            footnote: $"O link vale por {expiry} e só pode ser usado uma vez. Se você não pediu essa alteração, ignore este email: sua senha continua a mesma.");

        await SendMailAsync(user.Username, "Redefinir sua senha no Salgadin", text, html, cancellationToken);
    }

    public async Task SendGoogleAccountNoticeAsync(User user, CancellationToken cancellationToken = default)
    {
        var loginLink = BuildLink("/login");

        if (_environment.IsDevelopment())
        {
            _logger.LogInformation(
                "Password recovery requested for Google-only user {UserId}; notice email would point to {LoginLink}",
                user.Id,
                loginLink);
            return;
        }

        var text =
            Greeting(user) + Environment.NewLine + Environment.NewLine +
            "Recebemos um pedido para recuperar a senha da sua conta no Salgadin." + Environment.NewLine +
            "Sua conta foi criada com o Google, então não existe uma senha do Salgadin para redefinir." + Environment.NewLine + Environment.NewLine +
            $"Para entrar, use o botão \"Continuar com Google\": {loginLink}" + Environment.NewLine + Environment.NewLine +
            "Se você não fez esse pedido, pode ignorar este email.";

        var html = BuildHtml(
            preheader: "Sua conta usa o login com Google.",
            title: "Sua conta usa o Google",
            paragraphs:
            [
                WebUtility.HtmlEncode(Greeting(user)),
                "Recebemos um pedido para recuperar a senha da sua conta no Salgadin. Sua conta foi criada com o Google, então não existe uma senha do Salgadin para redefinir.",
                "Para entrar, use o botão <strong>Continuar com Google</strong> na tela de login.",
            ],
            buttonLabel: "Ir para o login",
            buttonUrl: loginLink,
            footnote: "Se você não fez esse pedido, pode ignorar este email.");

        await SendMailAsync(user.Username, "Como entrar no Salgadin", text, html, cancellationToken);
    }

    private async Task SendMailAsync(string to, string subject, string text, string html, CancellationToken cancellationToken)
    {
        if (!CanSendPasswordResetLinks)
        {
            throw new FeatureUnavailableException("A recuperação de senha não está disponível neste ambiente.");
        }

        using var message = new MailMessage
        {
            From = new MailAddress(
                _configuration["PasswordReset:FromEmail"]!,
                _configuration["PasswordReset:FromName"] ?? "Salgadin"),
            Subject = subject,
            Body = text,
            IsBodyHtml = false,
        };

        // Texto puro como corpo principal e HTML como alternativa: clientes que
        // nao mostram HTML continuam com um email legivel.
        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(html, null, MediaTypeNames.Text.Html));
        message.To.Add(to);

        using var client = new SmtpClient(
            _configuration["PasswordReset:Smtp:Host"],
            int.TryParse(_configuration["PasswordReset:Smtp:Port"], out var port) ? port : 587)
        {
            EnableSsl = !bool.TryParse(_configuration["PasswordReset:Smtp:EnableSsl"], out var enableSsl) || enableSsl,
            DeliveryMethod = SmtpDeliveryMethod.Network
        };

        var username = _configuration["PasswordReset:Smtp:Username"];
        var password = _configuration["PasswordReset:Smtp:Password"];

        if (!string.IsNullOrWhiteSpace(username))
        {
            client.Credentials = new NetworkCredential(username, password);
        }

        await client.SendMailAsync(message, cancellationToken);
    }

    /// <summary>
    /// Email simples em tabela com estilos inline (o que os clientes de email
    /// respeitam), nas cores do Salgadin.
    /// </summary>
    internal static string BuildHtml(
        string preheader,
        string title,
        IReadOnlyList<string> paragraphs,
        string buttonLabel,
        string buttonUrl,
        string footnote)
    {
        var body = string.Join(
            string.Empty,
            paragraphs.Select(p =>
                $"<p style=\"margin:0 0 14px;font-size:15px;line-height:1.55;color:#3d3833;\">{p}</p>"));
        var safeUrl = WebUtility.HtmlEncode(buttonUrl);

        return $"""
<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{WebUtility.HtmlEncode(title)}</title></head>
<body style="margin:0;padding:0;background:#f7f6f3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">{WebUtility.HtmlEncode(preheader)}</span>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f7f6f3;padding:32px 16px;">
<tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#ffffff;border:1px solid #e7e3dd;border-radius:16px;">
<tr><td style="padding:28px 28px 8px;">
<p style="margin:0 0 20px;font-size:15px;font-weight:600;color:#c2521c;">Salgadin</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600;color:#1c1714;">{WebUtility.HtmlEncode(title)}</h1>
{body}
</td></tr>
<tr><td style="padding:8px 28px 24px;">
<a href="{safeUrl}" style="display:inline-block;background:#c2521c;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 22px;border-radius:10px;">{WebUtility.HtmlEncode(buttonLabel)}</a>
</td></tr>
<tr><td style="padding:0 28px 28px;">
<p style="margin:0 0 10px;font-size:13px;line-height:1.5;color:#7a726a;">{WebUtility.HtmlEncode(footnote)}</p>
<p style="margin:0;font-size:12px;line-height:1.5;color:#9a928a;word-break:break-all;">Se o botão não funcionar, copie este endereço no navegador:<br>{safeUrl}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
""";
    }

    private string BuildLink(string pathAndQuery)
    {
        var baseUrl = GetBaseUrl();
        if (string.IsNullOrWhiteSpace(baseUrl))
        {
            throw new FeatureUnavailableException("A recuperação de senha não está disponível neste ambiente.");
        }

        return $"{baseUrl.TrimEnd('/')}{pathAndQuery}";
    }

    private static string Greeting(User user)
    {
        var name = user.Name?.Trim();
        if (string.IsNullOrEmpty(name))
        {
            return "Olá.";
        }

        var space = name.IndexOf(' ');
        return $"Olá, {(space > 0 ? name[..space] : name)}.";
    }

    private string GetBaseUrl()
    {
        var configuredBaseUrl = _configuration["PasswordReset:BaseUrl"];
        if (!string.IsNullOrWhiteSpace(configuredBaseUrl))
        {
            return configuredBaseUrl;
        }

        return _environment.IsDevelopment()
            ? "http://localhost:5173"
            : string.Empty;
    }
}
