using Salgadin.Models;

namespace Salgadin.Services;

public interface IPasswordResetLinkSender
{
    bool CanSendPasswordResetLinks { get; }

    /// <summary>Envia o link de redefinicao de senha (valido por <paramref name="expiresInMinutes"/>).</summary>
    Task SendAsync(User user, string token, int expiresInMinutes, CancellationToken cancellationToken = default);

    /// <summary>
    /// Avisa quem tem conta so com Google que nao existe senha para recuperar:
    /// basta entrar com o Google. A resposta da API continua a mesma para todos.
    /// </summary>
    Task SendGoogleAccountNoticeAsync(User user, CancellationToken cancellationToken = default);
}
