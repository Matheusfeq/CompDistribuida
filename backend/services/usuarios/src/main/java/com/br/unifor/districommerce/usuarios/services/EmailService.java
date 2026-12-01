package com.br.unifor.districommerce.usuarios.services;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.task.TaskExecutor;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Envia os e-mails de conta pelo SMTP configurado (Mailpit no ambiente local). */
@Slf4j
@Service
@RequiredArgsConstructor
public class EmailService {

    private final JavaMailSender mailSender;
    private final TaskExecutor taskExecutor; // executor padrão do Spring Boot

    @Value("${email.remetente}")
    private String remetente;
    @Value("${email.frontend-url}")
    private String frontendUrl;

    // Sem o nome digitado no cadastro: o texto do e-mail não leva conteúdo de terceiros
    public void enviarConfirmacao(String para, String token) {
        enviar(para, "Confirme seu e-mail no DistriCommerce",
                "Olá.\n\n"
                        + "Para ativar sua conta, abra o link abaixo (válido por tempo limitado e uma única vez):\n"
                        + frontendUrl + "/confirmar-email?token=" + token + "\n\n"
                        + "Se você não criou esta conta, ignore este e-mail.");
    }

    public void enviarRecuperacao(String para, String token) {
        enviar(para, "Redefinição de senha no DistriCommerce",
                "Olá.\n\n"
                        + "Para criar uma nova senha, abra o link abaixo (válido por tempo limitado e uma única vez):\n"
                        + frontendUrl + "/redefinir-senha?token=" + token + "\n\n"
                        + "Se você não pediu a redefinição, ignore este e-mail. Sua senha atual continua valendo.");
    }

    // Só depois do commit (não sai link de token que não foi gravado) e fora da thread da
    // requisição (SMTP lento não prende a conexão com o banco)
    private void enviar(String para, String assunto, String texto) {
        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setFrom(remetente);
        msg.setTo(para);
        msg.setSubject(assunto);
        msg.setText(texto);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    taskExecutor.execute(() -> entregar(msg));
                }
            });
        } else {
            taskExecutor.execute(() -> entregar(msg));
        }
    }

    // Falha de SMTP não desfaz o cadastro: o usuário pode pedir o reenvio
    private void entregar(SimpleMailMessage msg) {
        try {
            mailSender.send(msg);
        } catch (MailException e) {
            log.warn("Falha ao enviar e-mail '{}': {}", msg.getSubject(), e.getMessage());
        }
    }
}
