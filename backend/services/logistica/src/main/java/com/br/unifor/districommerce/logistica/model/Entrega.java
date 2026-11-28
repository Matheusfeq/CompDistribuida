package com.br.unifor.districommerce.logistica.model;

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
@Table(name = "entregas")
@Getter
@Setter
@NoArgsConstructor
public class Entrega {

    @Id
    private UUID pedidoId;
    private UUID usuarioId;
    private String veiculoId;
    private String codigoRastreio;
    private String status; // EM_TRANSITO, ENTREGUE

    // Última leitura de telemetria (cópia da mais recente em "leituras")
    private Double ultimaLatitude;
    private Double ultimaLongitude;
    private Double ultimaTemperatura;
    private Instant ultimaLeituraEm;

    @CreationTimestamp
    private Instant criadoEm;
    private Instant entregueEm;
}
