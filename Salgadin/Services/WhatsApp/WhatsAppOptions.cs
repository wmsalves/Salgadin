namespace Salgadin.Services.WhatsApp;

/// <summary>Configuracao da secao "WhatsApp" (variaveis WhatsApp__* no Render).</summary>
public sealed class WhatsAppOptions
{
    public const string SectionName = "WhatsApp";

    /// <summary>Liga o webhook real da Meta. Desligado por padrao.</summary>
    public bool Enabled { get; set; }

    /// <summary>Numero publico do Salgadin (so digitos, com DDI), usado no link wa.me.</summary>
    public string? PublicNumber { get; set; }

    public MetaOptions Meta { get; set; } = new();

    public sealed class MetaOptions
    {
        public string? PhoneNumberId { get; set; }
        public string? AccessToken { get; set; }
        public string? AppSecret { get; set; }
        public string? VerifyToken { get; set; }
        public string GraphApiVersion { get; set; } = "v25.0";
    }

    /// <summary>Tem o necessario para enviar mensagens pela Graph API.</summary>
    public bool CanSend =>
        !string.IsNullOrWhiteSpace(Meta.PhoneNumberId) && !string.IsNullOrWhiteSpace(Meta.AccessToken);
}
