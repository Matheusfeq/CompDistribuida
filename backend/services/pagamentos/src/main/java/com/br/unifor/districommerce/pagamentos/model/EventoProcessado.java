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

/** event_id de cada evento Kafka já aplicado. O Kafka entrega "pelo menos uma vez"; esta tabela descarta a repetição. */
@Entity
@Table(name = "eventos_processados")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class EventoProcessado {

    @Id
    private UUID eventId;
    private Instant processadoEm;
}
