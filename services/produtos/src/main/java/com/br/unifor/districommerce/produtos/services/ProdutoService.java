package com.br.unifor.districommerce.produtos.services;

import java.util.UUID;

import com.br.unifor.districommerce.produtos.model.Produto;
import com.br.unifor.districommerce.produtos.repositories.CategoriaRepository;
import com.br.unifor.districommerce.produtos.repositories.ProdutoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class ProdutoService {

    private final ProdutoRepository repository;
    private final CategoriaRepository categoriaRepository;

    /** Lista só produtos ativos, filtrando por trecho do nome e, opcionalmente, por categoria. */
    public Page<Produto> listar(String busca, UUID categoriaId, Pageable pageable) {
        String nome = busca == null ? "" : busca.trim();
        if (categoriaId == null) {
            return repository.findByAtivoTrueAndNomeContainingIgnoreCase(nome, pageable);
        }
        return repository.findByAtivoTrueAndCategoriaIdAndNomeContainingIgnoreCase(categoriaId, nome, pageable);
    }

    public Produto buscar(UUID id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Produto não encontrado"));
    }

    public Produto criar(Produto produto) {
        if (repository.existsBySku(produto.getSku())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "SKU já cadastrado");
        }
        validarCategoria(produto.getCategoriaId());
        produto.setId(UUID.randomUUID());
        return repository.save(produto);
    }

    public Produto atualizar(UUID id, Produto dados) {
        Produto produto = buscar(id);
        if (!produto.getSku().equals(dados.getSku()) && repository.existsBySku(dados.getSku())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "SKU já cadastrado");
        }
        validarCategoria(dados.getCategoriaId());
        produto.setSku(dados.getSku());
        produto.setNome(dados.getNome());
        produto.setDescricao(dados.getDescricao());
        produto.setPreco(dados.getPreco());
        produto.setCategoriaId(dados.getCategoriaId());
        produto.setAtributos(dados.getAtributos());
        produto.setAtivo(dados.isAtivo());
        return repository.save(produto);
    }

    /** Remoção lógica: o produto some do catálogo, mas continua existindo para pedidos antigos. */
    public void desativar(UUID id) {
        Produto produto = buscar(id);
        produto.setAtivo(false);
        repository.save(produto);
    }

    private void validarCategoria(UUID categoriaId) {
        if (categoriaId != null && !categoriaRepository.existsById(categoriaId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Categoria não existe");
        }
    }
}
