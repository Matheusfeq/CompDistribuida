package com.br.unifor.districommerce.produtos.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.produtos.model.ItemPreco;
import com.br.unifor.districommerce.produtos.model.Produto;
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
class ProdutoServiceTest {

    @Mock
    private ProdutoRepository repository;
    @Mock
    private CategoriaRepository categoriaRepository;

    private ProdutoService service;

    @BeforeEach
    void setUp() {
        service = new ProdutoService(repository, categoriaRepository);
    }

    // ---------- Criação ----------

    @Test
    void criaProdutoComVarejoEAtacadoOrdenandoOsPrecos() {
        when(repository.existsBySku("PERIF-001")).thenReturn(false);
        when(repository.save(any(Produto.class))).thenAnswer(inv -> inv.getArgument(0));

        // atacado informado antes do varejo: o serviço devolve ordenado por tipo
        Produto criado = service.criar(produto("PERIF-001", 10, atacado("80.00"), varejo("100.00")));

        assertThat(criado.getId()).isNotNull();
        assertThat(criado.getPrecos()).extracting(ItemPreco::getTipo)
                .containsExactly(ItemPreco.TIPO_VAREJO, ItemPreco.TIPO_ATACADO);
    }

    @Test
    void rejeitaSkuJaCadastrado() {
        when(repository.existsBySku("PERIF-001")).thenReturn(true);

        assertThatThrownBy(() -> service.criar(produto("PERIF-001", null, varejo("100.00"))))
                .satisfies(e -> assertStatus(e, HttpStatus.CONFLICT));
        verify(repository, never()).save(any());
    }

    @Test
    void rejeitaCategoriaInexistente() {
        UUID categoriaId = UUID.randomUUID();
        when(repository.existsBySku("PERIF-001")).thenReturn(false);
        when(categoriaRepository.existsById(categoriaId)).thenReturn(false);
        Produto produto = produto("PERIF-001", null, varejo("100.00"));
        produto.setCategoriaId(categoriaId);

        assertThatThrownBy(() -> service.criar(produto))
                .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST))
                .hasMessageContaining("Categoria não existe");
    }

    // ---------- Regras de preço ----------

    @Test
    void rejeitaProdutoSemPrecoDeVarejo() {
        assertRegraDePreco(produto("X-1", 10, atacado("80.00")), "preço de varejo");
    }

    @Test
    void rejeitaPrecoNegativo() {
        assertRegraDePreco(produto("X-1", null, varejo("-1.00")), "não pode ser negativo");
    }

    @Test
    void rejeitaTipoDePrecoDuplicado() {
        assertRegraDePreco(produto("X-1", null, varejo("100.00"), varejo("90.00")), "duplicado");
    }

    @Test
    void rejeitaTipoDeCatalogoInvalido() {
        assertRegraDePreco(produto("X-1", null, varejo("100.00"), new ItemPreco(3, new BigDecimal("50.00"))),
                "Tipo de catálogo inválido");
    }

    @Test
    void rejeitaQuantidadeMinimaDeAtacadoMenorQueDois() {
        assertRegraDePreco(produto("X-1", 1, varejo("100.00"), atacado("80.00")), "maior ou igual a 2");
    }

    @Test
    void rejeitaAtacadoMaisCaroOuIgualAoVarejo() {
        assertRegraDePreco(produto("X-1", 10, varejo("100.00"), atacado("100.00")), "deve ser menor");
    }

    @Test
    void rejeitaQuantidadeDeAtacadoSemPrecoDeAtacado() {
        assertRegraDePreco(produto("X-1", 10, varejo("100.00")), "exige preço de atacado");
    }

    @Test
    void rejeitaPrecoDeAtacadoSemQuantidadeMinima() {
        assertRegraDePreco(produto("X-1", null, varejo("100.00"), atacado("80.00")), "defina também qtAtacado");
    }

    // ---------- Atualização e remoção ----------

    @Test
    void naoPermiteAlterarSku() {
        Produto atual = produto("PERIF-001", null, varejo("100.00"));
        atual.setId(UUID.randomUUID());
        when(repository.findById(atual.getId())).thenReturn(Optional.of(atual));

        assertThatThrownBy(() -> service.atualizar(atual.getId(), produto("PERIF-999", null, varejo("100.00"))))
                .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST))
                .hasMessageContaining("SKU não pode ser alterado");
    }

    @Test
    void atualizacaoSubstituiOsPrecos() {
        Produto atual = produto("PERIF-001", null, varejo("100.00"));
        atual.setId(UUID.randomUUID());
        when(repository.findById(atual.getId())).thenReturn(Optional.of(atual));
        when(repository.save(any(Produto.class))).thenAnswer(inv -> inv.getArgument(0));

        Produto atualizado = service.atualizar(atual.getId(), produto("PERIF-001", 5, varejo("90.00"), atacado("70.00")));

        assertThat(atualizado.getQtAtacado()).isEqualTo(5);
        assertThat(atualizado.getPrecos()).extracting(ItemPreco::getPreco)
                .usingElementComparator(BigDecimal::compareTo)
                .containsExactly(new BigDecimal("90.00"), new BigDecimal("70.00"));
    }

    @Test
    void desativarERemocaoLogica() {
        Produto atual = produto("PERIF-001", null, varejo("100.00"));
        atual.setId(UUID.randomUUID());
        when(repository.findById(atual.getId())).thenReturn(Optional.of(atual));

        service.desativar(atual.getId());

        assertThat(atual.isAtivo()).isFalse();
        verify(repository).save(atual);
        verify(repository, never()).delete(any());
    }

    @Test
    void buscaDeProdutoInexistenteRetorna404() {
        UUID id = UUID.randomUUID();
        when(repository.findById(id)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.buscar(id)).satisfies(e -> assertStatus(e, HttpStatus.NOT_FOUND));
    }

    // ---------- Apoio ----------

    private void assertRegraDePreco(Produto produto, String trechoDaMensagem) {
        when(repository.existsBySku(produto.getSku())).thenReturn(false);

        assertThatThrownBy(() -> service.criar(produto))
                .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST))
                .hasMessageContaining(trechoDaMensagem);
        verify(repository, never()).save(any());
    }

    private Produto produto(String sku, Integer qtAtacado, ItemPreco... precos) {
        Produto p = new Produto();
        p.setSku(sku);
        p.setNome("Produto " + sku);
        p.setQtAtacado(qtAtacado);
        p.setPrecos(new ArrayList<>(List.of(precos)));
        return p;
    }

    private ItemPreco varejo(String preco) {
        return new ItemPreco(ItemPreco.TIPO_VAREJO, new BigDecimal(preco));
    }

    private ItemPreco atacado(String preco) {
        return new ItemPreco(ItemPreco.TIPO_ATACADO, new BigDecimal(preco));
    }

    private static void assertStatus(Throwable erro, HttpStatusCode esperado) {
        assertThat(erro).isInstanceOf(ResponseStatusException.class);
        assertThat(((ResponseStatusException) erro).getStatusCode()).isEqualTo(esperado);
    }
}
