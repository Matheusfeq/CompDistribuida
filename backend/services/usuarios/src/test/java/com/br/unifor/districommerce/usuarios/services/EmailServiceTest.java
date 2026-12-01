package com.br.unifor.districommerce.usuarios.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@ExtendWith(MockitoExtension.class)
class EmailServiceTest {

    @Mock
    private JavaMailSender mailSender;

    private EmailService service;

    @BeforeEach
    void setUp() {
        service = new EmailService(mailSender, Runnable::run); // executor síncrono: o teste vê o envio na hora
        ReflectionTestUtils.setField(service, "remetente", "nao-responda@districommerce.local");
        ReflectionTestUtils.setField(service, "frontendUrl", "http://localhost:3000");
    }

    @AfterEach
    void limpar() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void dentroDeTransacaoSoEnviaDepoisDoCommit() {
        TransactionSynchronizationManager.initSynchronization();

        service.enviarConfirmacao("ana@exemplo.com", "tok123");

        verify(mailSender, never()).send(any(SimpleMailMessage.class)); // rollback não deixa link de token inexistente
        TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
        verify(mailSender).send(any(SimpleMailMessage.class));
    }

    @Test
    void semTransacaoEnviaNaHora() {
        service.enviarRecuperacao("ana@exemplo.com", "tok123");

        verify(mailSender).send(any(SimpleMailMessage.class));
    }

    @Test
    void textoTemLinkComTokenESaudacaoSemNomeDigitado() {
        service.enviarConfirmacao("ana@exemplo.com", "tok123");

        ArgumentCaptor<SimpleMailMessage> msg = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(msg.capture());
        assertThat(msg.getValue().getTo()).containsExactly("ana@exemplo.com");
        assertThat(msg.getValue().getText())
                .startsWith("Olá.\n")
                .contains("http://localhost:3000/confirmar-email?token=tok123");
    }
}
