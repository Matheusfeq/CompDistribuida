package com.br.unifor.districommerce.logistica.model;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Uma mensagem de telemetria do veículo: posição GPS e temperatura do baú. */
@Entity
@Table(name = "leituras")
@Getter
@Setter
@NoArgsConstructor
public class Leitura {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private UUID pedidoId;
    private String veiculoId;
    private double latitude;
    private double longitude;
    private Double temperatura;
    private Instant lidoEm;
}
