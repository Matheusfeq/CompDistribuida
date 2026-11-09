# shared: contrato entre backend e frontend

`openapi.yaml` (OpenAPI 3.1) descreve a API que o frontend consome pelo API Gateway (`:8080`): rotas, parâmetros, corpos de requisição e resposta, e erros. É a fonte da verdade do formato dos dados entre as duas partes. Ver [ADR 0003](../docs/adr/0003-contrato-openapi-compartilhado.md).

## Quem usa e como

- **Frontend**: gera os tipos TypeScript a partir deste arquivo com o `openapi-typescript`, em `frontend/src/shared/model/contrato.ts`. Os modelos de `src/shared/model/` (`Produto`, `Pedido`, `Usuario`...) são apelidos desses tipos, então nenhum tipo do contrato é escrito à mão no frontend.
- **Backend**: os serviços Java implementam o contrato. Records de request e entidades devolvidas precisam ter os mesmos campos, tipos e status HTTP descritos aqui. Não há geração de código no Java.

## Mudando a API

1. Edite o `openapi.yaml` primeiro.
2. Ajuste o serviço Java para seguir o contrato.
3. Regenere os tipos do frontend e corrija o que o typecheck apontar:

```bash
cd frontend
npm run contrato            # regenera src/shared/model/contrato.ts
npm run contrato:conferir   # falha se o contrato.ts estiver desatualizado em relação ao yaml
```

O `contrato.ts` gerado fica versionado no git: o build Docker do frontend usa só a pasta `frontend/` como contexto e não enxerga esta pasta.
