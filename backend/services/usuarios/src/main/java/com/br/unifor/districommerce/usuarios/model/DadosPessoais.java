package com.br.unifor.districommerce.usuarios.model;

import java.util.List;

/** Tudo que o serviço de Usuários guarda sobre a pessoa (acesso aos dados, LGPD). */
public record DadosPessoais(Usuario usuario, List<Endereco> enderecos) {
}
