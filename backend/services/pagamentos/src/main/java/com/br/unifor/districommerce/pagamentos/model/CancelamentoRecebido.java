package com.br.unifor.districommerce.pagamentos.model;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "cancelamentos_recebidos")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class CancelamentoRecebido {

    @Id
    private UUID pedidoId;
    private Instant canceladoEm;
}
