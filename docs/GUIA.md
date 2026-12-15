# Guia da Caderneta de Voo

App: **https://ct2huu.github.io/Caderneta-de-Voo-Electr-nica/**

> Todas as imagens deste guia usam **dados fictícios** (modo demo). Os teus dados nunca saem do dispositivo: ficam guardados no browser (IndexedDB) e só os copias para outro sítio quando exportas uma cópia de segurança.

---

## 1. Procedimento para alimentar a app

### Que ficheiros usar

| Ficheiro | Onde se tira | Para quê | Obrigatório? |
|---|---|---|---|
| **Caderneta do PortalDOV (XLS ou PDF)** | PortalDOV › Caderneta › exportar Excel ou PDF | É a **fonte principal**: horas de bloco reais em UTC, aterragens de dia/noite, função (PIC/co-piloto/instrutor), sessões de simulador (FSTD) e os Pré-Totais. É só isto que vai para a caderneta da ANAC. | **Sim** |
| **Escala em iCal (.ics)** | Escala › exportar calendário | Complemento: tripulação por perna, folgas, férias, assistências, simulador, RIF, posicionamentos (DHC), voos reforçados e **tudo o que está planeado**. | Recomendado |
| Escala em XLS | Escala › exportar Excel | Alternativa ao iCal, mas não traz a tripulação. | Não |
| PDF da escala | — | **Não é preciso** (a app não o lê; usa o iCal). | Não |
| Template da caderneta electrónica (.xltx) | O ficheiro "Logbook FCL50 Template" | Só para gerar o Excel/PDF para a ANAC. Carrega-se uma vez e fica no dispositivo. | Para a ANAC |

### Primeira vez

1. Abre a app no telemóvel. No iPhone usa *Partilhar › Adicionar ao ecrã principal*; no Android, *Instalar app*. Assim abre como uma aplicação normal.
2. **Mais › Importar ficheiros › Escolher ficheiros** e escolhe a **Caderneta** do PortalDOV, em XLS ou PDF. Podes escolher vários ficheiros de uma vez (por exemplo, um PDF com os anos antigos e um XLS com o ano actual).
3. Outra vez **Escolher ficheiros**, agora com os ficheiros **iCal** da escala, tanto os meses voados como os que estão por voar. Se as exportações se sobrepuserem não há problema, porque os repetidos são eliminados. Nos dias do período de cada iCal, **a última importação substitui a anterior**: quando importares o realizado de um mês que antes tinhas importado como planeado, a tripulação, as horas, as trocas e os cancelamentos ficam actualizados.
4. **Mais › Definições**: nome, n.º da licença, n.º da caderneta digital, **posto** (Comandante, por defeito, ou Copiloto), **qualificação de instrução** (Automático, sem TRI/TRE, TRI ou TRE) e **"Sou qualificado no Funchal"**.
5. **Mais › Caderneta ANAC › Carregar template**: escolhe o `.xltx` da caderneta electrónica (só uma vez por dispositivo; também pode ir dentro da cópia de segurança).
6. **Mais › Cópia de segurança › Exportar cópia** e guarda o `.json` num sítio teu (iCloud, Google Drive, email para ti próprio).

### iPhone e iPad: importar o iCal pelo menu Partilhar

No iPhone, o Safari tenta abrir o `.ics` no Calendário e não deixa as apps web receberem ficheiros pelo menu Partilhar. A solução é um atalho que copia a escala e um botão **Colar** na app.

**Criar o atalho (uma vez):**
1. Abre a app **Atalhos** e toca em **+**.
2. Dá-lhe o nome **Copiar para a Caderneta**.
3. Toca no ícone ⓘ (ou no nome do atalho) e activa **Mostrar na Folha de Partilha**. Em *Tipos da Folha de Partilha* deixa só **Ficheiros**.
4. Junta a acção **Obter texto de** e escolhe *Entrada de atalho*.
5. Junta a acção **Copiar para a área de transferência**.
6. Opcional: junta **Mostrar notificação** com o texto "Escala copiada. Abre a Caderneta e toca em Colar".

**Usar:**
1. No PortalDOV, exporta o iCal. Quando aparecer o ficheiro (ou a pré-visualização do Calendário), toca em **Partilhar** e escolhe **Copiar para a Caderneta**. Também funciona a partir da app Ficheiros.
2. Abre a Caderneta, vai a *Mais › Importar ficheiros* e toca em **Colar escala (iCal) copiada**. Se o iPhone perguntar, toca em *Permitir colar*.

Se o botão não conseguir ler a área de transferência, abre-se uma caixa: mantém o dedo, escolhe **Colar** e toca em *Importar*. O mesmo botão aceita uma cópia de segurança `.json` copiada.

### Todos os meses

1. Exporta do PortalDOV a **Caderneta** (XLS ou PDF) do mês que acabou (ou de um período maior, porque os voos repetidos não se duplicam).
2. Exporta o **iCal** do mês que acabou (o realizado, que actualiza a tripulação e as alterações) e o do mês seguinte já publicado (o planeado). Vale sempre o iCal importado por último, por isso importa-os pela ordem em que os exportaste e não voltes a importar um iCal antigo depois de um mais recente do mesmo mês.
3. Importa os dois em **Mais › Importar ficheiros**.
4. Revê em **Voos** os voos novos: observações, tags (LVO, GO AROUND, MAYDAY…) e os ✓ "em folga", "em férias" ou "a pedido".
5. **Exporta uma cópia de segurança** (*Exportar cópia*).
6. Quando precisares de enviar à ANAC: **Mais › Caderneta ANAC › Gerar Excel ANAC** e/ou **PDF**, e assina com a Chave Móvel Digital, como dizem as instruções da caderneta electrónica.

### Voos fora do PortalDOV

Voos de recreio, de aeroclube ou outros que não estejam no PortalDOV lançam-se manualmente em *Voos › + Voo* (ver abaixo). Exporta a cópia de segurança depois, porque estes voos só existem na app.

### Usar em dois dispositivos (telemóvel e PC)

A app não sincroniza sozinha, porque nada passa por servidores. Para manter os dois iguais:

1. No dispositivo onde fizeste alterações: **Mais › Cópia de segurança › Exportar cópia**.
2. No outro: **Importar cópia** com esse `.json` e escolhe **Juntar**. Fica a versão mais recente de cada voo e de cada anotação. **Substituir** apaga o que lá estava e põe a cópia no lugar.

> Regra simples: exporta sempre a cópia depois de mexer e importa-a no outro dispositivo antes de mexer lá.

### O que é contado e o que não é

- **Horas de voo** vêm só da caderneta do PortalDOV. Voos que só aparecem na escala (em datas sem caderneta importada) aparecem como *"só escala"*, com horas planeadas estimadas (≈) e 1 descolagem + 1 aterragem estimadas. Nos voos reforçados (3 ou mais pilotos) não se estima nenhuma.
- **Períodos em falta**: cada exportação da caderneta traz os totais anteriores (Pré-Totais ou "Transporte das páginas anteriores"). Se entre duas importações faltar um período, *Mais › Caderneta ANAC* avisa entre que datas e quantas horas faltam. Importa a caderneta desse período para o aviso desaparecer.
- **Planeado** (tudo depois da data de referência) nunca conta como feito. Vês o planeado no filtro **Planeado**.
- Folgas, férias, assistências, RIF, exames e formação **nunca vão para a caderneta da ANAC**. Só aparecem nas estatísticas.

---

## 2. Guia das funções

### Resumo

![Resumo](img/01-resumo.png)

Filtros de período: **Planeado**, 30 dias, 90 dias, 6 meses, este ano, 12 meses, 3 anos e sempre. Mostra o n.º de voos, as horas (noite, IFR, PIC, co-piloto, instrutor), as aterragens e descolagens, as sessões FSTD, os voos em feriado e os voos em folga, em férias ou a pedido. O comandante não vê as horas de copiloto (e o copiloto não vê PIC).

O cartão **Escala no período** conta, para o período escolhido, os serviços de voo, dias de férias, folgas, assistências (e quantas foram activadas), simulador, formação/RIF, exames médicos e medicina no trabalho.

![Recência e Funchal](img/02-fnc-recencia.png)

- **Recência (90 dias)**: a regra FCL.060(b) e até quando tens as 3 aterragens válidas.
- **Funchal**: descolagens e aterragens em FNC nos últimos 6 meses. Só aparece se activares *"Sou qualificado no Funchal"* nas Definições.

**Horas de serviço (duty)**: duty total do período, n.º de serviços, média e maior duty. Conta do C/I ao C/O, pela escala iCal: voo, simulador, formação, RIF e posicionamentos. Nos serviços de um só dia, o iCal dá o C/I e o C/O exactos. Nos serviços de vários dias com estadia (longo curso), só há o C/I do primeiro dia e o C/O do último, por isso os dias são separados pelos voos e estimados (C/I 1 h antes da primeira partida, C/O 30 min depois da última chegada, 0 se a última perna for posicionamento). Esses aparecem com **~**. Os créditos (DTYCRD/BLKCRD) não entram.

**Limites de tempo**: duty nos últimos 7, 14 e 28 dias e block nos últimos 28 dias, no ano civil e em 12 meses, comparados com os limites EASA ORO.FTL.210 (60 h, 110 h, 190 h; 100 h, 900 h, 1000 h). O Acordo de Empresa pode ser mais restritivo.

![Aeroportos e aviões](img/03-aeroportos-avioes.png)

O voo mais longo e o mais curto, o ranking de todos os aeroportos (partidas + chegadas), os aviões (tipo e matrícula) com o n.º de voos e a última vez, e com quem voaste mais.

![Últimas vezes](img/04-ultimas-vezes.png)

**Últimas vezes**: folga, férias, a pedido, simulador, refrescamento, OPC/PC, line check e RIF (só para TRI/TRE).

![Planeado](img/05-planeado.png)

O filtro **Planeado** mostra o que vem aí: voos, destinos, folgas, férias e assistências da escala.

### Voos

![Voos](img/06-voos.png)

A lista de voos e sessões de simulador, com pesquisa e os mesmos filtros de período. Cada linha mostra a rota, a hora UTC, o avião, as tags e os ✓.

![Editar voo](img/07-voo-editar.png)

Toca num voo para escrever **observações**, pôr **tags** (LVO, GO AROUND, MAYDAY, PANPAN, AVARIA… e as tuas, que acrescentas nas Definições) e marcar **em folga / em férias / a pedido das escalas**. Também dá para lançar um voo manualmente.

![Lançar voo manualmente](img/20-voo-manual.png)

**Lançar voo manualmente** (*Voos › + Voo* ou *Mais › Lançar voo manualmente*): para voos que não estão no PortalDOV, por exemplo voos de recreio. Tem todos os campos da caderneta ANAC: aeroportos em IATA ou ICAO (LPCS, LPEV…), modelo e matrícula livres, operação multipiloto ou monopiloto (SE/ME), tempos, descolagens e aterragens, comandante e observações. Se deixares o tempo total vazio, é calculado pelas horas. Depois de guardar podes juntar tags e ✓, e mais tarde **Editar dados do voo** ou **Apagar**. Estes voos entram na caderneta ANAC e nas estatísticas, e as importações do PortalDOV nunca os substituem.

### Mapa

![Mapa](img/08-mapa.png)

As rotas voadas desenhadas em arco, com a espessura proporcional ao n.º de voos, e os filtros de período (incluindo o Planeado). Funciona sem internet.

### Escala

![Férias](img/09-ferias.png)

**Férias**: dias gozados e dias restantes face ao direito anual (42 dias por defeito, editável), mais as ausências (licença parental, faltas).

![Assistências](img/10-assistencias.png)

**Assistências**: quantas fizeste face ao limite anual (12 por defeito) e quantas foram **activadas** (houve serviço no mesmo dia), com a percentagem.

![Simulador](img/11-simulador.png)

**Simulador**: sessões agrupadas por bloco, com a **função** em cada sessão. Sem TRI/TRE só há Aluno ou Manning; TRI junta Instrutor; TRE junta Instrutor e Verificador. As regras automáticas (por exemplo REF/OPC → Aluno) podem ser corrigidas sessão a sessão.

![Médicos](img/12-medicos.png)

**Médicos**: exames aeromédicos (UCSO) e medicina no trabalho (MDTO), com a data do último.

**Duty**: horas de serviço por mês (n.º de serviços, total e maior duty) e, ao abrir cada mês, a lista dia a dia com o código, C/I–C/O (hora de Lisboa) e a duração. Estimado e planeado aparecem marcados. A folha *Duty* também vai no Excel de *Exportar estatísticas*.

![Escala planeada](img/13-escala-planeado.png)

**Planeado**: a lista do que está escalado no futuro. Os separadores da Escala são Férias, Assistências, Simulador, Médicos, Formação, Duty, Planeado e Feriados. Também há os separadores **Formação** (eLearning, Ground e RIF, em horas) e **Feriados** (feriados nacionais calculados automaticamente).

### Mais

![Importar e ANAC](img/14-mais-importar-anac.png)

- **Importar**: caderneta (XLS ou PDF), iCal, escala XLS, cópia `.json` e template `.xltx`. A app reconhece o tipo sozinha.
- **Caderneta ANAC**: verificações (avisos como a diferença nos Pré-Totais ou um período da caderneta em falta), **Gerar Excel ANAC** (o template da caderneta electrónica preenchido, com as fórmulas intactas e várias páginas se for preciso) e **PDF / imprimir**.
- **Exportar estatísticas**: Excel com todos os voos (observações, tags, ✓), escala e estatísticas por período.

![PDF ANAC](img/17-pdf-anac.png)

![Cópia de segurança](img/15-backup.png)

**Cópia de segurança**: *Exportar cópia* (com ou sem o template), *Importar cópia* (Juntar ou Substituir) e a data da última cópia exportada.

![Definições](img/16-definicoes.png)

**Definições**: dados do piloto, posto (Comandante/Copiloto), qualificação de instrução, férias por ano, limite de assistências, Funchal, tags, códigos da escala (o significado de cada código, editável), regras da função no simulador e tipos de avião.

### Tema e PC

![Tema escuro](img/18-tema-escuro.png)

O botão no canto superior direito alterna entre **Claro**, **Escuro** e **Sistema**. Também está no topo de *Mais*.

![PC](img/19-pc.png)

No computador, a navegação passa para uma barra lateral à esquerda.

---

## 3. Privacidade

- O site e o repositório **não têm dados pessoais**: nem voos, nem nomes de tripulantes, nem licenças. Os exemplos são fictícios.
- Os teus dados ficam só no browser do dispositivo. Se limpares os dados do site ou desinstalares a app, perdes-os, por isso **exporta cópias de segurança**.
- O ficheiro de cópia `.json` tem a tua vida profissional: guarda-o num sítio privado e não o publiques.
