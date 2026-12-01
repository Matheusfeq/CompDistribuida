package com.br.unifor.districommerce.usuarios.services;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

/** Envia os e-mails de conta pelo SMTP configurado (Mailpit no ambiente local). */
@Slf4j
@Service
@RequiredArgsConstructor
public class EmailService {

    private final JavaMailSender mailSender;

    @Value("${email.remetente}")
    private String remetente;
    @Value("${email.frontend-url}")
    private String frontendUrl;

    public void enviarConfirmacao(String para, String nome, String token) {
        enviar(para, "Confirme seu e-mail no DistriCommerce",
                "Olá, " + nome + ".\n\n"
                        + "Para ativar sua conta, abra o link abaixo (válido por tempo limitado e uma única vez):\n"
                        + frontendUrl + "/confirmar-email?token=" + token + "\n\n"
                        + "Se você não criou esta conta, ignore este e-mail.");
    }

    public void enviarRecuperacao(String para, String nome, String token) {
        enviar(para, "Redefinição de senha no DistriCommerce",
                "Olá, " + nome + ".\n\n"
                        + "Para criar uma nova senha, abra o link abaixo (válido por tempo limitado e uma única vez):\n"
                        + frontendUrl + "/redefinir-senha?token=" + token + "\n\n"
                        + "Se você não pediu a redefinição, ignore este e-mail. Sua senha atual continua valendo.");
    }

    // Falha de SMTP não desfaz o cadastro: o usuário pode pedir o reenvio
    private void enviar(String para, String assunto, String texto) {
        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setFrom(remetente);
        msg.setTo(para);
        msg.setSubject(assunto);
        msg.setText(texto);
        try {
            mailSender.send(msg);
        } catch (MailException e) {
            log.warn("Falha ao enviar e-mail '{}': {}", assunto, e.getMessage());
        }
    }
}
