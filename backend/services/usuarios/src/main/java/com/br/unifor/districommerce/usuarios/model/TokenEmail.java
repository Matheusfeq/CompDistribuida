package com.br.unifor.districommerce.usuarios.model;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Token de uso único enviado por e-mail. Só o hash fica no banco. */
@Entity
@Table(name = "tokens_email")
@Getter
@Setter
@NoArgsConstructor
public class TokenEmail {

    public static final String CONFIRMACAO = "CONFIRMACAO";
    public static final String RECUPERACAO = "RECUPERACAO";

    @Id
    private UUID id;
    private UUID usuarioId;
    private String tipo; // CONFIRMACAO ou RECUPERACAO
    private String tokenHash;
    private Instant expiraEm;
    private Instant usadoEm;
}
