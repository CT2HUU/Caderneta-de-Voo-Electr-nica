# Caderneta de Voo Electrónica

App web (PWA) para pilotos: importa a **Caderneta de Voo** e as **Escalas** exportadas do PortalDOV, preenche a caderneta
**EASA FCL.050** (template da caderneta electrónica) para a ANAC e mostra estatísticas, mapa de rotas, férias, assistências, simulador e mais. Gere também os pedidos de upgrade e jumpseat nos voos da escala.
Pensada para o telemóvel; funciona também no PC e offline.

**Abrir:** https://ct2huu.github.io/Caderneta-de-Voo-Electr-nica/ (no telemóvel: *Partilhar › Adicionar ao ecrã principal*).

📖 **[Guia de utilização e procedimento (com imagens)](docs/GUIA.md)**

## Privacidade

- Este repositório tem **só código**. Não tem voos, escalas, nomes de tripulantes nem dados de licença — e não deve ter.
- Os dados ficam no browser de cada dispositivo (IndexedDB). Nada é enviado para servidores.
- Para ter o PC e o telemóvel iguais: *Mais › Exportar cópia* num, *Importar cópia* no outro (as alterações mais recentes ganham).
- Guarde as cópias (`caderneta-backup-*.json`) num sítio privado. O `.gitignore` impede que ficheiros `.json`, `.xls`, `.ics`, `.pdf`, etc. entrem no repositório.
- O template da caderneta electrónica (`.xltx`) não está no repositório: carrega-se uma vez na app (e pode ir dentro da cópia de segurança).

## O que lê

| Ficheiro | Origem | Para quê |
|---|---|---|
| Caderneta de Voo (`.xls` ou `.pdf`) | PortalDOV | voos e sessões FSTD com horas reais em UTC, pré-totais → caderneta ANAC e estatísticas |
| Escala (`.ics`) | PortalDOV | actividades, tripulação por voo, folgas, férias, assistências, simulador, formação |
| Escala (`.xls`, é uma tabela HTML) | PortalDOV | actividades (sem tripulação) |
| Template da caderneta electrónica (`.xltx`) | fornecido ao piloto | base da caderneta ANAC (fórmulas e formatação ficam intactas) |
| Cópia de segurança (`.json`) | esta app | sincronizar dispositivos |

Escalas que se sobrepõem não ficam duplicadas (fica o registo com mais informação; no planeado, a exportação mais recente).
Só voos e FSTD vão para a ANAC; RIF, exames médicos, assistências, férias e folgas ficam só nas estatísticas. O planeado (datas futuras) nunca conta.

## Desenvolvimento

Sem build: HTML + módulos JS. Bibliotecas em `lib/` (SheetJS 0.18.5, Apache-2.0; JSZip 3.10.1, MIT; pdf.js 3.11.174, Apache-2.0, só carregado ao importar um PDF; Tesseract.js 5.1.1 com o modelo `eng` 4.0.0_best_int, Apache-2.0, só carregado ao ler um print de upgrade — o texto é lido no dispositivo, por isso a CSP tem `'wasm-unsafe-eval'`).
Dados geográficos em `data/` (aeroportos: airportsdata, MIT; terra: Natural Earth, domínio público).

```
python3 -m http.server   # e abrir http://localhost:8000
npm test                 # testes com dados sintéticos
```

Os testes e a demonstração usam **só dados inventados**.
