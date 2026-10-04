package com.br.unifor.districommerce.produtos.services;

import java.util.List;
import java.util.UUID;

import com.br.unifor.districommerce.produtos.model.Categoria;
import com.br.unifor.districommerce.produtos.repositories.CategoriaRepository;
import com.br.unifor.districommerce.produtos.repositories.ProdutoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class CategoriaService {

    private final CategoriaRepository repository;
    private final ProdutoRepository produtoRepository;

    public List<Categoria> listar() {
        return repository.findAll();
    }

    public Categoria buscar(UUID id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Categoria não encontrada"));
    }

    public Categoria criar(Categoria categoria) {
        categoria.setId(UUID.randomUUID());
        validarPai(categoria);
        return repository.save(categoria);
    }

    public Categoria atualizar(UUID id, Categoria dados) {
        Categoria categoria = buscar(id);
        categoria.setNome(dados.getNome());
        categoria.setPaiId(dados.getPaiId());
        validarPai(categoria);
        return repository.save(categoria);
    }

    public void remover(UUID id) {
        Categoria categoria = buscar(id);
        if (repository.existsByPaiId(id) || produtoRepository.existsByCategoriaId(id)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Categoria possui subcategorias ou produtos");
        }
        repository.delete(categoria);
    }

    private void validarPai(Categoria categoria) {
        UUID paiId = categoria.getPaiId();
        if (paiId == null) {
            return;
        }
        if (paiId.equals(categoria.getId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Categoria não pode ser pai de si mesma");
        }
        if (!repository.existsById(paiId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Categoria pai não existe");
        }
    }
}
