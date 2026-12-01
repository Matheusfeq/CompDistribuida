package com.br.unifor.districommerce.usuarios.model;

import java.time.Instant;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "usuarios")
@Getter
@Setter
@NoArgsConstructor
public class Usuario {

    @Id
    private UUID id;
    private String email;
    @JsonIgnore
    private String senhaHash;
    private String nome;
    private String papel; // CLIENTE, FORNECEDOR ou ADMIN
    private Instant criadoEm;
    // false por padrão: só fica true pela confirmação do link ou nas contas semeadas (AdminInicial, ClienteInicial)
    @JsonIgnore
    private boolean emailConfirmado;
    @JsonIgnore
    private Instant anonimizadoEm;
}
