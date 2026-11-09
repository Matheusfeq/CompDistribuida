package com.br.unifor.districommerce.usuarios.services;

import java.util.List;
import java.util.UUID;

import com.br.unifor.districommerce.usuarios.model.Endereco;
import com.br.unifor.districommerce.usuarios.repositories.EnderecoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class EnderecoService {

    private final EnderecoRepository repository;

    public List<Endereco> listar(UUID usuarioId) {
        return repository.findByUsuarioId(usuarioId);
    }

    public Endereco adicionar(UUID usuarioId, Endereco endereco) {
        endereco.setId(UUID.randomUUID());
        endereco.setUsuarioId(usuarioId);
        return repository.save(endereco);
    }

    public Endereco atualizar(UUID usuarioId, UUID id, Endereco dados) {
        Endereco endereco = repository.findByIdAndUsuarioId(id, usuarioId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Endereço não encontrado"));
        endereco.setCep(dados.getCep());
        endereco.setLogradouro(dados.getLogradouro().trim());
        endereco.setNumero(dados.getNumero().trim());
        endereco.setComplemento(dados.getComplemento() != null && !dados.getComplemento().isBlank()
                ? dados.getComplemento().trim()
                : null);
        endereco.setBairro(dados.getBairro().trim());
        endereco.setCidade(dados.getCidade().trim());
        endereco.setUf(dados.getUf().trim().toUpperCase());
        return repository.save(endereco);
    }

    public void remover(UUID usuarioId, UUID id) {
        Endereco endereco = repository.findByIdAndUsuarioId(id, usuarioId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Endereço não encontrado"));
        repository.delete(endereco);
    }
}
