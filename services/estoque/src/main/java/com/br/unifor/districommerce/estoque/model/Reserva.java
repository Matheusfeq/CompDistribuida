package com.br.unifor.districommerce.estoque.model;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

@Entity
@Table(name = "reservas")
@Getter
@Setter
@NoArgsConstructor
public class Reserva {

    @Id
    private UUID id;
    private UUID pedidoId;
    private UUID produtoId;
    private int quantidade;
    private String status; // RESERVADO, CONFIRMADO, LIBERADO, EXPIRADO
    private Instant expiraEm;

    @CreationTimestamp
    private Instant criadoEm;
}
