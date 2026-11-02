package com.br.unifor.districommerce.pagamentos.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

@Entity
@Table(name = "transacoes")
@Getter
@Setter
@NoArgsConstructor
public class Transacao {

    @Id
    private UUID id;
    private UUID pedidoId;
    private BigDecimal valor;
    private String gatewayId;
    private String status; // PENDENTE, APROVADO, RECUSADO, REEMBOLSADO
    private int tentativas = 1;

    @CreationTimestamp
    private Instant criadoEm;
    @UpdateTimestamp
    private Instant atualizadoEm;
}
