# Report Conta Revolut (PWA)

Web app estática e instalável (PT-PT) com o relatório da conta. Os dados vivem **só cifrados** em `data.enc.json`
(AES-256-GCM, chave PBKDF2-SHA256 com 600 000 iterações e salt aleatório, palavra-passe em `APP_PASSWORD`). O browser decifra com WebCrypto.
Sem dependências nem CDN. Funciona offline (service worker guarda a shell e o ficheiro cifrado). A app procura sozinha uma versão nova ao abrir e quando volta para o primeiro plano (`updateViaCache: 'none'`); se houver uma, recarrega uma vez. A versão aparece junto de «Sair» (por exemplo v10.3.0). Depois de uma palavra-passe certa, a sessão fica neste aparelho 30 dias (a chave AES-GCM, não extraível, fica no IndexedDB; a palavra-passe nunca é gravada). «Sair» apaga a sessão. Quando os dados se atualizam (por exemplo o sync Coverflex de 3 em 3 dias), o `update.sh` reutiliza o salt: a sessão no telemóvel continua válida e o relatório abre sem pedir a palavra-passe. O login só volta a aparecer ao fim de 30 dias, depois de «Sair», ou se a palavra-passe mudar (aí usa-se `./update.sh --change-password`).

## Publicação

- Repositório público: `https://github.com/xoqes88-devwannabe/report-conta`
- App (GitHub Pages, ramo `main`, raiz): `https://xoqes88-devwannabe.github.io/report-conta/`
- Caminhos no `manifest.json` e no service worker são relativos (`./`, `sw.js`), para funcionar no subcaminho `/report-conta/`.
- Há um ficheiro `.nojekyll` para o Pages servir os ficheiros tal como estão.
- A página declara uma CSP estrita por `<meta>` (`script-src 'self'`; estilos inline da própria app continuam permitidos porque o GitHub Pages não deixa definir cabeçalhos HTTP).

## Ficheiros
`index.html`, `boot.js`, `app.js`, `style.css`, `manifest.json`, `sw.js`, `icons/` (SVG + PNG 192/512/180/32), `data.enc.json` (único ficheiro de dados),
`encrypt.mjs` / `decrypt.mjs` (Node ≥ 20), `update.sh`, `tests/`.

## Atualização mensal (rotina)
1. Obter o JSON atual (fica **fora** desta pasta, p.ex. em `/workspace/gastos-data/data.json`):
   `APP_PASSWORD=… node decrypt.mjs data.enc.json /workspace/gastos-data/data.json`
2. Acrescentar o novo mês a cada array (todos têm 1 valor por mês, na ordem de `months`) e atualizar `months`, `period`, `updated`,
   `totalEx`, `cats`, `merchants`, `biggest`, `wdSpend`, `wdN`, `wdHeat`, `heatVals`, `bucket*`, `recurring`, `insights`, `notes`.
   Os rótulos e o ano de cada mês são derivados de `period` + `months` (o primeiro mês do período). Quando o relatório passa a outro ano, atualiza `period` (por exemplo `jan 2026 – jan 2027`). Nas entradas de `biggest`, usa datas com ano (`DD/MM/AAAA` ou `AAAA-MM-DD`) para não misturar janeiro de dois anos. Opcionalmente podes gravar `monthKeys` (`["2026-01", …]`).
   Esquema: usar o JSON decifrado como modelo (não versionar o texto claro neste repositório).
3. `APP_PASSWORD=… ./update.sh /caminho/para/data.json "Dados de <mês>"` — recifra (reutiliza o salt, IV novo), valida a decifragem, faz commit **apenas** de `data.enc.json` e `git push` para `origin`. O JSON em claro tem de estar fora desta pasta. O GitHub Pages atualiza sozinho.
4. Se a palavra-passe mudar: `APP_PASSWORD=…nova… ./update.sh --change-password /caminho/para/data.json "Nova palavra-passe"`. Isto gera salt novo; a sessão de 30 dias e o Face ID deixam de servir até entrares outra vez. `--new-salt` continua a ser aceite como alias.
5. O service worker vai buscar o `data.enc.json` novo à rede primeiro; em caso de falha de rede **ou** de HTTP de erro, usa a cópia em cache.
6. Se mudares o código da app, sobe a versão da cache em `sw.js` (`report-shell-vN`).
7. A sessão no telemóvel sobrevive às atualizações de dados. Só é preciso voltar a entrar depois de 30 dias, de «Sair», ou de uma mudança de palavra-passe (`--change-password`).

Nunca escrever o JSON em texto claro dentro desta pasta nem imprimir `APP_PASSWORD` / `REVOLUT_PDF_PASSWORD`.

## Face ID e risco residual
O modo preferido é WebAuthn PRF: a chave AES fica embrulhada e só se desembrulha depois da biometria. Se o autenticador não suportar PRF, a app cai no modo «portão»: guarda uma chave AES-GCM **não extraível** no IndexedDB e só a usa depois do Face ID. A janela de 1 hora também guarda uma chave utilizável (não extraível) para reabrir sem novo pedido. Qualquer script na mesma origem `*.github.io` poderia, em tese, usar essas chaves enquanto estão no dispositivo. A CSP reduz XSS nesta app, mas não isola origens irmãs no mesmo `github.io`. Não há forma, só no cliente, de eliminar esse risco residual.

## Reconstruir tudo (box reposta)
Clonar `https://github.com/xoqes88-devwannabe/report-conta.git` para `/workspace/gastos-app`. Os dados em claro reconstroem-se decifrando o último `data.enc.json` com `APP_PASSWORD`, ou a partir dos emails dos extratos mensais (zips cifrados com `REVOLUT_PDF_PASSWORD`) e dos scripts de análise, se existirem na box.

## Testar localmente
Os testes usam um conjunto sintético (não os dados reais):

```
node tests/run.mjs
```

Isto gera dados sintéticos, cifra-os, serve a app em `/report-conta/` e corre regressões (login, offline, 13 meses, totais, service worker, scripts de publicação). Também podes servir à mão: `python3 -m http.server 8123 --bind 127.0.0.1`.

## Instalar
iPhone: abrir o URL no Safari → Partilhar → «Adicionar ao ecrã principal». Android: Chrome → ⋮ → «Instalar app» (ou «Adicionar ao ecrã principal»).
