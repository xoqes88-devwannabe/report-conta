# Report Conta Revolut (PWA)

Web app estática e instalável (PT-PT) com o relatório da conta. Os dados vivem **só cifrados** em `data.enc.json`
(AES-256-GCM, chave PBKDF2-SHA256 com 600 000 iterações e salt aleatório, palavra-passe em `APP_PASSWORD`). O browser decifra com WebCrypto.
Sem dependências nem CDN. Funciona offline (service worker guarda a shell e o ficheiro cifrado). Depois de uma palavra-passe certa, a sessão fica neste aparelho 30 dias (a chave AES-GCM, não extraível, fica no IndexedDB; a palavra-passe nunca é gravada). «Sair» apaga a sessão. Se os dados forem recifrados (mesmo com a mesma palavra-passe, o `update.sh` gera um salt novo), a chave guardada deixa de servir e o ecrã de login volta a aparecer — é o esperado.

## Publicação

- Repositório público: `https://github.com/xoqes88-devwannabe/report-conta`
- App (GitHub Pages, ramo `main`, raiz): `https://xoqes88-devwannabe.github.io/report-conta/`
- Caminhos no `manifest.json` e no service worker são relativos (`./`, `sw.js`), para funcionar no subcaminho `/report-conta/`.
- Há um ficheiro `.nojekyll` para o Pages servir os ficheiros tal como estão.

## Ficheiros
`index.html`, `app.js`, `style.css`, `manifest.json`, `sw.js`, `icons/` (SVG + PNG 192/512/180/32), `data.enc.json` (único ficheiro de dados),
`encrypt.mjs` / `decrypt.mjs` (Node ≥ 20), `update.sh`, `tests/e2e.mjs`.

## Atualização mensal (rotina)
1. Obter o JSON atual (fica **fora** desta pasta, p.ex. em `/workspace/gastos-data/data.json`):
   `APP_PASSWORD=… node decrypt.mjs data.enc.json /workspace/gastos-data/data.json`
2. Acrescentar o novo mês a cada array (todos têm 1 valor por mês, na ordem de `months`) e atualizar `months`, `period`, `updated`,
   `totalEx`, `cats`, `merchants`, `biggest`, `wdSpend`, `wdN`, `wdHeat`, `heatVals`, `bucket*`, `recurring`, `insights`, `notes`.
   Esquema: usar o JSON decifrado como modelo (não versionar o texto claro neste repositório).
3. `APP_PASSWORD=… ./update.sh /caminho/para/data.json "Dados de <mês>"` — recifra, valida a decifragem, faz commit e `git push` para `origin` (o remoto aponta para este repositório). O GitHub Pages atualiza sozinho.
4. O service worker vai buscar o `data.enc.json` novo à rede primeiro; em caso de falha, usa a cópia em cache.
5. Se mudares o código da app, sobe a versão da cache em `sw.js` (`report-shell-vN`).
6. Depois de recifrar (`update.sh` gera sempre um salt novo), a sessão guardada no telemóvel deixa de decifrar e o login aparece de novo. É o esperado; volta a meter a palavra-passe. O mesmo acontece se mudares a palavra-passe.

Nunca escrever o JSON em texto claro dentro desta pasta nem imprimir `APP_PASSWORD` / `REVOLUT_PDF_PASSWORD`.

## Reconstruir tudo (box reposta)
Clonar `https://github.com/xoqes88-devwannabe/report-conta.git` para `/workspace/gastos-app`. Os dados em claro reconstroem-se decifrando o último `data.enc.json` com `APP_PASSWORD`, ou a partir dos emails dos extratos mensais (zips cifrados com `REVOLUT_PDF_PASSWORD`) e dos scripts de análise, se existirem na box.

## Testar localmente
`python3 -m http.server 8123 --bind 127.0.0.1` e `APP_PASSWORD=… node tests/e2e.mjs http://localhost:8123/` (Chrome headless: palavra-passe errada falha, certa abre na primeira secção, a sessão sobrevive ao reload, «Sair» volta ao login; screenshots em `/workspace/gastos-app-screens`).

## Instalar
iPhone: abrir o URL no Safari → Partilhar → «Adicionar ao ecrã principal». Android: Chrome → ⋮ → «Instalar app» (ou «Adicionar ao ecrã principal»).
