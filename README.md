# Painel SEAL (web)

Painel só de leitura, com os indicadores do SEAL no mesmo visual do SEAL no celular. Next.js 16, sem banco de dados.

- O SEAL publica um resumo (JSON, só totais). O painel lê esse resumo e desenha as telas.
- O resumo vem **sempre do Google Drive** (as 4 variáveis `PAINEL_DRIVE_*`); não há dado de exemplo.
- Telas: Início, Bloqueômetro, Home Care, MONITORO e Jurimetria (só totais). Em `public/legado/modulos/`.

## Rodar no seu computador

```powershell
npm install
npm run dev        # http://localhost:3000
npm test           # testes de sessão, senha, Drive e do cadastro (este usa o MySQL do .env.local)
```

No desenvolvimento, `.env.local` com `AUTH_DEV=1` entra sem senha (como `dev@exemplo.local`). **Isso é recusado em produção.**

## Entrada: e-mail e senha, ou Google (cadastro no MySQL)

Só entra quem está **cadastrado e ativo** no banco. Pode entrar com e-mail e senha ou, se o Google estiver configurado, com o Google: nesse caso o e-mail da conta Google precisa ser **o mesmo do cadastro** (e confirmado pelo Google). Conta Google sem cadastro, ou com cadastro inativo, é recusada.

1. Crie o banco no MySQL e um usuário só dele (`SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES`).
2. Ponha a conexão em `DATABASE_URL` (`.env.local` no seu computador; variável no Coolify). Nunca no código nem no Git.
3. Crie as tabelas: `node --env-file=.env.local scripts/criar-tabelas.mjs` (pode repetir sem problema).
4. Crie o 1º administrador: `node --env-file=.env.local scripts/criar-admin.mjs seu.email@pge.mt.gov.br "Seu Nome"`. A senha provisória aparece uma vez, no terminal; no primeiro acesso a troca é obrigatória.
5. Os outros usuários são cadastrados pelo próprio administrador, no menu **Usuários** (`/admin`).

| Variável | O que é |
|---|---|
| `URL_PUBLICA` | o endereço público, com `https://` e sem barra no fim |
| `SESSAO_SEGREDO` | 32+ caracteres aleatórios (veja o comando no `.env.exemplo`); trocar derruba todas as sessões |
| `DATABASE_URL` | conexão com o MySQL do cadastro |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | (opcional) cliente OAuth "Aplicativo da Web" do Google Cloud. Em **URIs de redirecionamento autorizados**, cadastre `https://SEU-DOMINIO/api/auth/retorno` (e, para testar, `http://localhost:3000/api/auth/retorno`); tela de consentimento **Interna**, escopos `openid` e `email`. O segredo só no Coolify/`.env.local` |
| `GOOGLE_DOMINIO` | (opcional) sugere o domínio da PGE na tela do Google; quem decide é o cadastro |
| `PAINEL_DRIVE_CLIENT_ID` / `PAINEL_DRIVE_CLIENT_SECRET` / `PAINEL_DRIVE_REFRESH_TOKEN` / `PAINEL_DRIVE_FILE_ID` | leitura do resumo no Google Drive (os 4 juntos; veja abaixo) |

No desenvolvimento, `AUTH_DEV=1` no `.env.local` permite abrir `/api/auth/dev` e entrar como `dev@exemplo.local` (administrador de mentira, sem banco). **Isso é recusado em produção.**

## Usuários e permissões

- Menu **Usuários** (só administradores): cadastrar e-mail e nome, ligar/desligar **Ativo**, marcar **Administrador** e as **áreas** que a pessoa vê (Bloqueômetro, Home Care, MONITORO), **gerar nova senha provisória** e remover. Há um histórico de quem mudou o quê.
- A senha provisória aparece **uma vez**, na tela do administrador (cookie de 30 s, só nessa tela, nunca na URL).
- O cadastro é conferido no banco a **cada pedido**: desativar, remover ou trocar a senha vale na hora, mesmo para quem já está logado.
- Cada pessoa só recebe as telas das suas áreas (abas, páginas e `/api/painel` filtram no servidor).
- Ninguém consegue se desativar, se tirar de administrador ou se remover, e sempre sobra um administrador ativo.
- **Banco fora do ar = ninguém entra** (nem os já logados): o painel nunca "libera na dúvida".

## Como a entrada é protegida

- Senhas guardadas só como hash `scrypt` (N=32768, sal único por senha); a senha em si nunca vai para o banco, nem para o histórico.
- Regras da senha: 10 a 128 caracteres, ao menos 3 tipos (maiúscula, minúscula, número, símbolo), sem o seu e-mail, sem as muito comuns. A provisória é gerada ao acaso e a pessoa é obrigada a trocá-la.
- **5 senhas erradas** bloqueiam a conta por **15 minutos** (mesmo com a senha certa) e há um freio por aparelho. Erro de e-mail, de senha e conta inativa dão a **mesma resposta**, no mesmo tempo, para não revelar quem é cadastrado.
- Trocar ou redefinir a senha **derruba as outras sessões**.
- Google: fluxo "código" com PKCE, `state` e `nonce` por tentativa (cookie assinado de 10 minutos); o `id_token` vem direto do Google por TLS e é conferido (emissor, cliente, validade, nonce, e-mail confirmado). Quem entra pelo Google não precisa trocar a senha provisória.
- Sessão: cookie `__Host-painel` (HttpOnly, Secure, SameSite=Lax) assinado com HMAC-SHA256, validade de 12 horas. Formulários só aceitam o próprio site (checagem de origem).
- O porteiro (`src/proxy.ts`) barra tudo sem sessão e sem cadastro ativo, e `/api/painel` confere de novo.
- Teste de verdade, com o MySQL: `node --env-file=.env.local --test tests/`.

## Publicar no Coolify

`Dockerfile` pronto (Next em modo `standalone`, usuário sem privilégios, porta 3000). Use "Dockerfile" como tipo de build, o domínio com HTTPS e as variáveis acima.

## De onde vêm os números (o publicador no SEAL)

O SEAL tem o módulo `servico/painel_publicador.py`, que monta o resumo e grava `painel-atual.json`. Com a credencial do Drive, o publicador envia esse arquivo ao Google Drive e o painel o lê de lá.

- **Desligado por padrão.** Liga definindo a variável de ambiente `SEAL_PAINEL_PASTA` (a pasta de saída) no processo do serviço do SEAL.
- **Só totais.** Usa as mesmas contas das telas do SEAL no celular e depois LIMPA: sem número de processo, sem a lista de bloqueios, grupos com menos de 5 casos viram "demais", sem tarefa nem intimação do MONITORO.
- **Trava final.** Se sobrar, em qualquer ponto, um número CNJ, um CPF ou uma chave como `processo`, `cnj`, `paciente`, `teor`, nada é gravado (o motivo fica em `painel_publicador.ultimo()`).
- **Só grava se mudou.** Sem mudança, renova a hora a cada 30 minutos (o painel mostra a idade do dado). Uma tela que falha mantém a última publicada e entra em `meta.atrasadas`.
- Testes: `python -m unittest tests/test_painel_publicador.py` (na pasta do SEAL).
- Se houver credencial (`painel_drive` no `config.json` ou `SEAL_PAINEL_DRIVE`), depois de gravar envia o mesmo arquivo ao Google Drive (`servico/painel_drive.py`). Falha no Drive não impede a gravação local.

## O resumo pelo Google Drive

- A autorização é feita uma vez, com `portal/autorizar_drive.py` (cliente OAuth "Aplicativo para computador", escopo `drive.file`: o app só enxerga o arquivo que ele mesmo criou). Gera `drive.json` com `client_id`, `client_secret`, `refresh_token` e, depois do 1º envio, `file_id`. **Esse arquivo fica fora do projeto e nunca vai ao Git ou ao chat.**
- No Coolify, cadastre os 4 valores `PAINEL_DRIVE_*` (do `drive.json`). O painel pergunta ao Drive no máximo a cada 30 s e, se o Drive falhar, mostra a última cópia boa.
- Testes: `node --test tests/`.
