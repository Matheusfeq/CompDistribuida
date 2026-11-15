package com.br.unifor.districommerce.logistica.repositories;

import java.util.List;

import com.br.unifor.districommerce.logistica.model.Veiculo;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VeiculoRepository extends JpaRepository<Veiculo, String> {

    List<Veiculo> findAllByOrderByIdAsc();
}
