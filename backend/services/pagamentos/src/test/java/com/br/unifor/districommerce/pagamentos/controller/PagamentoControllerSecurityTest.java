package com.br.unifor.districommerce.pagamentos.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.UUID;

import com.br.unifor.districommerce.pagamentos.config.SecurityConfig;
import com.br.unifor.districommerce.pagamentos.model.Transacao;
import com.br.unifor.districommerce.pagamentos.services.PagamentoService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Autorização das rotas de pagamento. A consulta de transação por pedido era aberta a qualquer usuário
 * logado (um cliente via o pagamento do pedido de outro); agora fica sob /pagamentos/admin/**.
 */
@WebMvcTest(PagamentoController.class)
@Import(SecurityConfig.class)
// O application.yml exige ${JWT_PUBLIC_KEY}; o valor só precisa existir, pois o JwtDecoder real não é criado (mock abaixo)
@TestPropertySource(properties = "JWT_PUBLIC_KEY=classpath:chave-nao-usada-no-teste.pem")
class PagamentoControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private PagamentoService pagamentoService;

    // O token é montado pelo jwt() do spring-security-test; o decoder real (chave pública) não é usado
    @MockitoBean
    private JwtDecoder jwtDecoder;

    private final UUID pedidoId = UUID.randomUUID();

    @Test
    void clienteNaoConsultaTransacaoDePedido() throws Exception {
        mockMvc.perform(get("/pagamentos/admin/pedido/{id}", pedidoId).with(jwt().authorities(papel("CLIENTE"))))
                .andExpect(status().isForbidden());
        verifyNoInteractions(pagamentoService);
    }

    @Test
    void adminConsultaTransacaoDePedido() throws Exception {
        Transacao transacao = new Transacao();
        transacao.setId(UUID.randomUUID());
        transacao.setPedidoId(pedidoId);
        transacao.setValor(new BigDecimal("150.00"));
        transacao.setStatus("APROVADO");
        when(pagamentoService.buscarPorPedido(pedidoId)).thenReturn(transacao);

        mockMvc.perform(get("/pagamentos/admin/pedido/{id}", pedidoId).with(jwt().authorities(papel("ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pedidoId").value(pedidoId.toString()));
    }

    @Test
    void rotaAntigaSemAdminNaoExpoeTransacao() throws Exception {
        // a rota aberta deixou de existir: o cliente não tem mais caminho para a transação alheia
        mockMvc.perform(get("/pagamentos/pedido/{id}", pedidoId).with(jwt().authorities(papel("CLIENTE"))))
                .andExpect(status().isNotFound());
        verifyNoInteractions(pagamentoService);
    }

    @Test
    void semTokenRetorna401() throws Exception {
        mockMvc.perform(get("/pagamentos/admin/pedido/{id}", pedidoId))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void listagemPaginadaDeTransacoesExigeAdmin() throws Exception {
        when(pagamentoService.listar(any(), any())).thenReturn(Page.empty());

        mockMvc.perform(get("/pagamentos/admin/transacoes").with(jwt().authorities(papel("CLIENTE"))))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/pagamentos/admin/transacoes?page=0&size=10&status=APROVADO")
                        .with(jwt().authorities(papel("ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.totalElements").value(0));
    }

    private static SimpleGrantedAuthority papel(String papel) {
        return new SimpleGrantedAuthority("ROLE_" + papel);
    }
}
