package com.br.unifor.districommerce.produtos.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.produtos.model.Categoria;
import com.br.unifor.districommerce.produtos.repositories.CategoriaRepository;
import com.br.unifor.districommerce.produtos.repositories.ProdutoRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class CategoriaServiceTest {

    @Mock
    private CategoriaRepository repository;
    @Mock
    private ProdutoRepository produtoRepository;

    private CategoriaService service;

    @BeforeEach
    void setUp() {
        service = new CategoriaService(repository, produtoRepository);
    }

    @Test
    void criaSubcategoriaQuandoPaiExiste() {
        UUID paiId = UUID.randomUUID();
        when(repository.existsById(paiId)).thenReturn(true);
        when(repository.save(any(Categoria.class))).thenAnswer(inv -> inv.getArgument(0));

        Categoria criada = service.criar(categoria("Mouses", paiId));

        assertThat(criada.getId()).isNotNull();
        assertThat(criada.getPaiId()).isEqualTo(paiId);
    }

    @Test
    void rejeitaCategoriaPaiInexistente() {
        UUID paiId = UUID.randomUUID();
        when(repository.existsById(paiId)).thenReturn(false);

        assertThatThrownBy(() -> service.criar(categoria("Mouses", paiId)))
                .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST));
        verify(repository, never()).save(any());
    }

    @Test
    void rejeitaCategoriaComoPaiDeSiMesma() {
        Categoria atual = categoria("Periféricos", null);
        atual.setId(UUID.randomUUID());
        when(repository.findById(atual.getId())).thenReturn(Optional.of(atual));

        assertThatThrownBy(() -> service.atualizar(atual.getId(), categoria("Periféricos", atual.getId())))
                .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST))
                .hasMessageContaining("pai de si mesma");
    }

    @Test
    void bloqueiaRemocaoDeCategoriaComSubcategorias() {
        Categoria atual = categoriaSalva();
        when(repository.existsByPaiId(atual.getId())).thenReturn(true);

        assertThatThrownBy(() -> service.remover(atual.getId()))
                .satisfies(e -> assertStatus(e, HttpStatus.CONFLICT));
        verify(repository, never()).delete(any());
    }

    @Test
    void bloqueiaRemocaoDeCategoriaComProdutos() {
        Categoria atual = categoriaSalva();
        when(repository.existsByPaiId(atual.getId())).thenReturn(false);
        when(produtoRepository.existsByCategoriaId(atual.getId())).thenReturn(true);

        assertThatThrownBy(() -> service.remover(atual.getId()))
                .satisfies(e -> assertStatus(e, HttpStatus.CONFLICT));
        verify(repository, never()).delete(any());
    }

    @Test
    void removeCategoriaVazia() {
        Categoria atual = categoriaSalva();
        when(repository.existsByPaiId(atual.getId())).thenReturn(false);
        when(produtoRepository.existsByCategoriaId(atual.getId())).thenReturn(false);

        service.remover(atual.getId());

        verify(repository).delete(atual);
    }

    private Categoria categoriaSalva() {
        Categoria c = categoria("Periféricos", null);
        c.setId(UUID.randomUUID());
        when(repository.findById(c.getId())).thenReturn(Optional.of(c));
        return c;
    }

    private Categoria categoria(String nome, UUID paiId) {
        Categoria c = new Categoria();
        c.setNome(nome);
        c.setPaiId(paiId);
        return c;
    }

    private static void assertStatus(Throwable erro, HttpStatusCode esperado) {
        assertThat(erro).isInstanceOf(ResponseStatusException.class);
        assertThat(((ResponseStatusException) erro).getStatusCode()).isEqualTo(esperado);
    }
}
