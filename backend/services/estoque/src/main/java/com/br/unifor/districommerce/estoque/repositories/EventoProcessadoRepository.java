package com.br.unifor.districommerce.estoque.repositories;

import java.util.UUID;

import com.br.unifor.districommerce.estoque.model.EventoProcessado;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EventoProcessadoRepository extends JpaRepository<EventoProcessado, UUID> {
}
