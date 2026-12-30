# Guia da Caderneta de Voo

App: **https://ct2huu.github.io/Caderneta-de-Voo-Electr-nica/**

> ⚠︎ **Aviso:** a app faz uma análise geral e indicativa. Qualquer decisão operacional deve basear-se nos manuais (OM-A, ROV) e na regulamentação oficial em vigor, e não na app.

> Todas as imagens deste guia usam **dados fictícios** (modo demo). Os teus dados nunca saem do dispositivo: ficam guardados no browser (IndexedDB) e só os copias para outro sítio quando exportas uma cópia de segurança.

---

## 1. Procedimento para alimentar a app

### Que ficheiros usar

| Ficheiro | Onde se tira | Para quê | Obrigatório? |
|---|---|---|---|
| **Caderneta do PortalDOV (XLS ou PDF)** | PortalDOV › Caderneta › exportar Excel ou PDF | É a **fonte principal**: horas de bloco reais em UTC, aterragens de dia/noite, função (PIC/co-piloto/instrutor), sessões de simulador (FSTD) e os Pré-Totais. É só isto que vai para a caderneta da ANAC. | **Sim** |
| **Escala em iCal (.ics)** | Escala › exportar calendário | Complemento: tripulação por perna, folgas, férias, assistências, simulador, RIF, posicionamentos (DHC), voos reforçados e **tudo o que está planeado**. | Recomendado |
| Escala em XLS | Escala › exportar Excel | Alternativa ao iCal, mas não traz a tripulação. | Não |
| PDF do Planeamento | Planeamento › PDF ("Individual duty plan") | Alternativa ao iCal para um mês: actividades, voos, Sign-on e Sign-off de cada dia, simulador e formação. **Não traz a tripulação nem a matrícula**: se importares depois o iCal do mesmo mês, ficam as do iCal (e se importares o PDF depois do iCal, a tripulação mantém-se). | Opcional |
| Template da caderneta electrónica (.xltx) | O ficheiro "Logbook FCL50 Template" | Só para gerar o Excel/PDF para a ANAC. Carrega-se uma vez e fica no dispositivo. | Para a ANAC |

### Primeira vez

1. Abre a app no telemóvel. No iPhone usa *Partilhar › Adicionar ao ecrã principal*; no Android, *Instalar app*. Assim abre como uma aplicação normal.
2. **Mais › Importar ficheiros › Escolher ficheiros** e escolhe a **Caderneta** do PortalDOV, em XLS ou PDF. Podes escolher vários ficheiros de uma vez (por exemplo, um PDF com os anos antigos e um XLS com o ano actual).
3. Outra vez **Escolher ficheiros**, agora com os ficheiros **iCal** da escala, tanto os meses voados como os que estão por voar. Se as exportações se sobrepuserem não há problema, porque os repetidos são eliminados. Nos dias do período de cada iCal, **a última importação substitui a anterior**: quando importares o realizado de um mês que antes tinhas importado como planeado, a tripulação, as horas, as trocas e os cancelamentos ficam actualizados. Na primeira escala com nomes a app pergunta se queres **guardar os nomes da tripulação** (ver *Nomes da tripulação*, em Mais).
4. **Mais › Definições**: nome, n.º da licença, n.º da caderneta digital, **posto** (Comandante, por defeito, ou Copiloto), **qualificação de instrução** (Automático, sem TRI/TRE, TRI ou TRE) e **"Sou qualificado no Funchal"**.
5. **Mais › Caderneta ANAC › Carregar template**: escolhe o `.xltx` da caderneta electrónica (só uma vez por dispositivo; também pode ir dentro da cópia de segurança).
6. **Mais › Cópia de segurança › Partilhar / exportar cópia** e guarda o `.json` num sítio teu (iCloud, Google Drive, email para ti próprio). No telemóvel abre o menu de partilha: para passar a cópia a outro dispositivo usa **AirDrop** (iPhone, iPad, Mac), **Quick Share** ou **Bluetooth** (Android; aí a cópia segue como `.txt`, com o mesmo conteúdo). No outro dispositivo guarda o ficheiro, abre a app, *Importar cópia* → escolhe o ficheiro → *Juntar*.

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
4. Se ainda não o fizeste no fim de cada serviço, confirma as **horas reais** dos serviços do mês em *Escala › Duty* (ver abaixo).
5. Revê em **Voos** os voos novos: observações, tags (LVO, GO AROUND, MAYDAY…) e os ✓ "em folga", "em férias" ou "a pedido".
6. **Exporta uma cópia de segurança** (*Partilhar / exportar cópia*).
7. Quando precisares de enviar à ANAC: **Mais › Caderneta ANAC › Gerar Excel ANAC** e/ou **PDF**, e assina com a Chave Móvel Digital, como dizem as instruções da caderneta electrónica.

### No fim de cada serviço de voo

A escala (iCal) só tem as horas planeadas. No fim do serviço do dia, a app mostra no **Resumo** o cartão *"Fim do serviço de dd/mm?"*: toca em **Actualizar horas** e põe a hora real de apresentação (Sign-on) e de fim (Sign-off), ou em **Foram as da escala**. Também podes tocar em qualquer serviço em *Escala › Duty*. Os limites, o FDP e os repousos passam a usar as horas reais; sem isso são indicativos.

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

- **Recência (90 dias)**: a regra FCL.060(b), por tipo de avião (a família A320, ceo e neo, conta junta; outros tipos, por exemplo de voos de recreio, aparecem à parte) e até quando tens as 3 descolagens e 3 aterragens válidas. Só contam as registadas na caderneta. Nos dias sem caderneta importada, os voos da escala mostram uma estimativa (1 por voo, 0 se reforçado), marcada como tal e **sem contar para a validade**, porque não se sabe quem foi PF. As sessões de simulador aparecem como informação: a caderneta não regista aterragens no simulador, mas as feitas num FFS também contam.
- **Funchal**: descolagens e aterragens em FNC nos últimos 6 meses. Só aparece se activares *"Sou qualificado no Funchal"* nas Definições.

**Horas de serviço (duty)**: duty total do período, n.º de serviços, média e maior duty. Conta do Sign-on ao Sign-off, pela escala iCal: voo, simulador, formação, RIF e posicionamentos. Nos serviços de um só dia, o iCal dá o Sign-on e o Sign-off exactos. Nos serviços de vários dias com estadia (longo curso), só há o Sign-on do primeiro dia e o Sign-off do último, por isso os dias são separados pelos voos e estimados (Sign-on 1 h antes da primeira partida, Sign-off 30 min depois da última chegada, 0 se a última perna for posicionamento). Esses aparecem com **~**. Os créditos (DTYCRD/BLKCRD) não entram.

Dois serviços a menos de 3 h um do outro (6 h se um deles for um posicionamento, por exemplo o autocarro TP19xx logo a seguir ao voo) contam como um só serviço.

**Limites de tempo**, à data de referência, em duas tabelas:

- **FTL (OM-A cap. 7, tripulação técnica)**: duty 55 h em 7 dias, 110 h em 14 dias e 190 h em 28 dias; block 95 h em 28 dias, 900 h em 52 semanas e 1000 h em 12 meses.
- **Acordo de Empresa (RUPT cl. 30.ª e 31.ª)**: voo + simulador 90 h em 28 dias, 270 h no trimestre civil e 850 h em 52 semanas (o simulador conta, excepto como aluno em cursos de qualificação); tempo de trabalho 48 h em 7 dias, 180 h em 28 dias, 480 h no trimestre e 1800 h em 52 semanas (duty + exames médicos).

As assistências em casa contam a 25% (nas instalações/aeroporto: 100% no OM-A e 50% no AE; escolhe nas Definições). Por baixo aparece um resumo dos avisos do ano (FDP, repousos, recuperação, folgas). O detalhe está em *Escala › Limites*.

![Aeroportos e aviões](img/03-aeroportos-avioes.png)

O voo mais longo e o mais curto, o ranking de todos os aeroportos (partidas + chegadas), os aviões (tipo e matrícula) com o n.º de voos e a última vez, e com quem voaste mais.

![Últimas vezes](img/04-ultimas-vezes.png)

**Últimas vezes**: folga, férias, a pedido, simulador, refrescamento, OPC/PC, line check e RIF (só para TRI/TRE).

![Planeado](img/05-planeado.png)

O filtro **Planeado** mostra o que vem aí: voos, destinos, folgas, férias e assistências da escala.

### Voos

![Voos](img/06-voos.png)

A lista de voos e sessões de simulador, com pesquisa e os mesmos filtros de período. Cada linha mostra a rota, a hora UTC, o avião, as tags e os ✓.

No filtro **Planeado** aparece tudo o que tens para a frente, não só os voos: simuladores, eLearning e formação, RIF, exames médicos, assistências, posicionamentos, folgas e férias. A lista está agrupada por dia: a data aparece uma vez, ao meio das actividades desse dia, e uma linha mais grossa separa cada dia do seguinte. Os voos estão em hora local e as outras actividades em hora de Lisboa. Por baixo de cada dia aparece o **PSV planeado** (Sign-on e Sign-off, FDP, máximo e margem, sectores) e, no início do dia, **a hora a partir da qual podes sair de calços** (ou apresentar-te, num serviço de solo) e a **margem** até ao voo planeado. A conta faz-se a partir da chegada a calços do último voo: calços + repouso mínimo (12 h na base, 11 h fora, ou mais se o AE ou o OM-A o exigirem) + tempo de transição (AE cl. 24.ª: na base 4 h entre voos e 2 h entre voo e serviço de solo; fora da base, o tempo da escala na tabela do ROV). Se houver folga ou férias pelo meio: calços + repouso + 2 h + folga (24 h por dia) + 2 h, ou seja 12 + 4 + 48 h numa folga de 2 dias (AE cl. 21.ª n.º 12 e cl. 24.ª n.º 4 e 5). As +2 h de repouso da cl. 34.ª n.º 2 contam quando o serviço de voo ou de simulador, desde a apresentação (cl. 6.ª n.º 40), toca as 02:00–05:59 de Lisboa. Na folga, o início arredonda à hora seguinte ao fim do repouso e da transição (cl. 21.ª n.º 12), e a app avisa quando arredondou. Cada parcela da conta mostra a cláusula e a alínea em que se baseia. Margem abaixo de 1 h aparece a âmbar e negrito; se faltar tempo, a vermelho. No fim de cada rotação de longo-curso aparece o mínimo de folgas seguidas da cl. 38.ª (dias da rotação + períodos críticos 02h–06h + conjuntos de 45° de longitude, a dividir por 2, mínimo 2), comparado com as folgas planeadas. Depois de um voo de longo-curso o repouso já inclui os factores da cl. 41.ª, e as estadias fora da base aparecem mesmo quando passam de 48 h, no dia local do voo de regresso. Por baixo vês o repouso propriamente dito, com o mínimo do OM-A e do AE. A tabela de tempos de transição muda com regularidade: importa o PDF “Tempos de transição” do ROV em *Mais › Importar ficheiros* (fica só no dispositivo; também se edita em *Definições*).

![Editar voo](img/07-voo-editar.png)

Toca num voo para escrever **observações**, pôr **tags** (LVO, GO AROUND, MAYDAY, PANPAN, AVARIA… e as tuas, que acrescentas nas Definições) e marcar **em folga / em férias / a pedido das escalas**. Nos voos como copiloto, o PortalDOV não traz o nome do comandante: escreve-o em **Nome do comandante (PIC)** para a caderneta ANAC (o AMC1 FCL.050 pede-o). Também dá para lançar um voo manualmente.

![Lançar voo manualmente](img/20-voo-manual.png)

**Lançar voo manualmente** (*Voos › + Voo* ou *Mais › Lançar voo manualmente*): para voos que não estão no PortalDOV, por exemplo voos de recreio. Tem todos os campos da caderneta ANAC: aeroportos em IATA ou ICAO (LPCS, LPEV…), modelo e matrícula livres, operação multipiloto ou monopiloto (SE/ME), tempos, descolagens e aterragens, comandante e observações. Se deixares o tempo total vazio, é calculado pelas horas. A app não deixa gravar tempos impossíveis (minutos acima de 59, noite, IFR ou funções acima do tempo total, aterragens negativas ou com decimais). Depois de guardar podes juntar tags e ✓, e mais tarde **Editar dados do voo** ou **Apagar**. Estes voos entram na caderneta ANAC e nas estatísticas, e as importações do PortalDOV nunca os substituem.

### Mapa

![Mapa](img/08-mapa.png)

As rotas voadas desenhadas em arco, com a espessura proporcional ao n.º de voos, e os filtros de período (incluindo o Planeado). Funciona sem internet.

### Escala

![Férias](img/09-ferias.png)

**Férias**: dias gozados e dias restantes face ao direito anual (42 dias por defeito, editável), mais as ausências (licença parental, faltas). O cartão **Férias pelo Acordo de Empresa** separa os dias por tipo (preferenciais, escolares, variáveis e remanescentes; PLIC = preferenciais, SLIC = escolares e RLIC = remanescentes por defeito, os outros códigos defines nas Definições), mostra as últimas PLIC e SLIC gozadas e as próximas planeadas, verifica as regras dos períodos (até 4; o maior com pelo menos 14 dias e o menor com pelo menos 7) e que escolares e preferenciais não calham no mesmo ano (cl. 46.ª n.º 3 b); sem preferenciais, 14 dias de escolares) e mostra a pontuação de cada período por quinzena (+4, +2, −2, −4; as variáveis não pontuam).

![Folgas](img/22-folgas.png)

**Folgas**: folgas por mês face ao mínimo do AE (10, menos 2 por cada 7 dias de férias ou ausência) e aos 7 dias livres do OM-A; folgas no ano (111), dias livres em 12 semanas (24), intervalos de mais de 6 dias entre folgas (11 no regime alternativo, nas Definições), o último sábado + domingo de folga (de 6 em 6 semanas) e a folga de aniversário (põe o dia nas Definições). No mesmo separador, **Trabalho em folga ou férias** conta, pelos ✓ dos voos, os convites aceites por trimestre (máx. 2), os dias de folga pagos (máx. 8 por ano) e os dias de férias cedidos (máx. 4 por ano), como no RRRGS cl. 13.ª-B.

![Assistências](img/10-assistencias.png)

**Assistências**: quantas fizeste face ao limite anual (24 por ano civil, assistências + reservas) e por mês (6), e quantas foram **activadas** (houve serviço no mesmo dia), com a percentagem.

![Simulador](img/11-simulador.png)

**Simulador**: sessões agrupadas por bloco, com a **função** em cada sessão. Sem TRI/TRE só há Aluno ou Manning; TRI junta Instrutor; TRE junta Instrutor e Verificador. As regras automáticas (por exemplo REF/OPC → Aluno) podem ser corrigidas sessão a sessão.

![Médicos](img/12-medicos.png)

**Médicos**: exames aeromédicos (UCSO) e medicina no trabalho (MDTO), com a data do último.

**Duty**: horas de serviço por mês (n.º de serviços, total e maior duty) e, ao abrir cada mês, a lista dia a dia com o código, Sign-on–Sign-off (hora de Lisboa), a duração, o **FDP e o seu máximo**, o **repouso antes** e o mínimo, e se foi early start, late finish ou nocturno. Horas reais, escala, estimado e planeado aparecem marcados. Toca num serviço para pôr as horas reais.

![Horas reais de um serviço](img/23-duty-horas-reais.png)

A folha *Duty* do Excel de *Exportar estatísticas* tem tudo isto.

![Limites](img/21-limites.png)

**Limites**: as tabelas de limites acumulados (OM-A e AE) e:

- **Recuperação semanal (OM-A)**: 36 h com 2 noites locais, no máximo de 168 em 168 h, 60 h depois de 4 serviços disruptivos, e 2 dias locais duas vezes por mês.
- **Serviços disruptivos e nocturnos**: early start (apresentação 05:00–05:59), late finish (fim 23:00–01:59), nocturnos (23:00–06:29) e LND, com os limites do AE (máx. 2 nocturnos seguidos e 3 em 7 dias).
- **FDP acima do máximo**: o FDP vai da apresentação aos calços do último sector a operar. O máximo é o mais restritivo entre o OM-A (tabela 7.1C, ou 7.1D se a aclimatização for desconhecida, com a extensão de 1 h da 7.1E) e o AE (cl. 35.ª no médio-curso, incluindo as 6 h fora da base com apresentação entre as 22h e as 6h; cl. 43.ª no longo-curso).
- **Repouso abaixo do mínimo**: OM-A (12 h na base, 10 h fora, 14 h com 4 h ou mais de fuso, ou o serviço anterior se for maior) e AE cl. 34.ª e 41.ª (12 h antes de voo na base, 9 h antes de solo, 11 h fora, +2 h se o serviço tocou 02:00–05:59; longo-curso com os factores). Conta sempre o maior.

Tudo isto é indicativo, sobretudo enquanto as horas forem as da escala.

![Escala planeada](img/13-escala-planeado.png)

**Calculadora** (em desenvolvimento; não dispensa a consulta dos manuais e regulamentos aplicáveis): PSV máximo (OM-A 7.1C/7.1D/7.1E e AE cl. 35.ª ou 43.ª) a partir da hora de apresentação e dos sectores, com os últimos calços e o fim do serviço; repouso mínimo entre voos, simuladores e serviço de terra, na base ou fora (OM-A e AE cl. 34.ª, com as regras dos instrutores e as +2 h entre as 02:00 e as 05:59), com o próximo Sign-on possível, as folgas depois de uma rotação de longo-curso (cl. 38.ª), o próximo voo possível (também com dias de folga ou férias pelo meio, e depois de um voo de longo-curso com os factores da cl. 41.ª: serviço acima de 10:15, apresentação entre as 18h e as 8h, chegada entre as 22h e as 14h, block ininterrupto acima de 10 h, fuso acima de 2 h e os mínimos por zonas atravessadas) e, se indicares o voo seguinte, o tempo de calços a calços e a margem.

**Planeado**: a lista do que está escalado no futuro. Os separadores da Escala são Férias, Folgas, Assistências, Duty, Limites, Simulador, Médicos, Formação, Planeado e Feriados. Também há os separadores **Formação** (eLearning, Ground e RIF, em horas) e **Feriados** (feriados nacionais, Terça-feira de Carnaval e o feriado municipal da base, que o AE também conta: base do Porto = Maia, na segunda-feira a seguir ao 2.º domingo de julho, porque o aeroporto fica na Maia; base de Lisboa = 13 de junho. A base escolhe-se nas Definições ou é detectada pela escala. É só informativo).

**Teste das horas por ADS-B** (Mais, experimental): escolhe um voo recente e toca em *Testar*. A app procura o avião em fontes públicas de ADS-B (adsb.fi, airplanes.live, adsb.lol e OpenSky) e mostra o que cada uma devolve e as horas que se tiram dos dados (saída de calços, descolagem, aterragem, chegada a calços, em UTC). Só envia a matrícula e a data; nada é guardado nem muda a caderneta. *Copiar resultado* copia o relatório para o enviares. A conta OpenSky é opcional: carrega o `credentials.json` que o OpenSky descarrega (no teste ou em *Importar ficheiros*) ou cola o client id e o secret. A chave fica só no dispositivo (não vai na cópia de segurança).

#### Descanso (plano para os próximos voos)

Em *Escala › Descanso* (também pelo cartão *Plano de descanso*, no Resumo e em *Voos › Planeado*) vês as **próximas acções**: a que horas te deves deitar e acordar, e quanto falta para cada uma, seguidas da lista das próximas 24 h (refeições, exercício, sesta, último café, luz e Sign-on). Todas as horas são locais, as mesmas que o telemóvel mostra no sítio onde estás. Se ainda não chegaste, o ecrã diz de que sítio são as horas. As contagens actualizam-se sozinhas. Em *Serviços seguintes*, toca num serviço dos próximos 14 dias para ver o sono planeado. Em estadias com menos de 48 h o plano mantém o ritmo de casa, já convertido para a hora local; com 48 h ou mais passa para a noite local. As tuas horas habituais de sono e os tempos de deslocação mudam-se em *O meu sono*, no mesmo ecrã. É uma sugestão geral, com base em fontes públicas (indicadas no ecrã): não é aconselhamento médico e não substitui o OM-A. As assistências não entram no plano.

### Pedidos (upgrades e jumpseats)

Os voos da escala (iCal ou PDF do planeamento) com os pedidos de **upgrade** e **jumpseat** dos colegas, e os pedidos que faz a outros comandantes.

- **Hoje**: os voos do dia, a hora a partir da qual se confirma a matrícula (45 min antes da partida, na hora local do aeroporto), os pedidos por decidir nos próximos 7 dias e os seus pedidos para hoje e amanhã.
- **Próximos voos**: agrupados por dia como em *Voos › Planeado*, com o dia de hoje assinalado. Os voos que partem nas próximas 72 h (quando já se pode pedir upgrade) têm a barra laranja e o aviso *Já se pode pedir upgrade, está dentro da janela de 72h para o voo.*. Em cada voo: matrícula, Upgrade, JS cockpit e JS cabine; a caixa com um contorno forte indica que há pedidos desse tipo.
- **Novo pedido**: Nome no bilhete, Quem pediu, PNR e Nº de pessoas, Notas, Tipo e Estado. Em *Quem pediu*, o botão 📇 abre os contactos do telemóvel onde o browser o permite (Chrome em Android); no iPhone (Safari) escreve-se à mão, com sugestões de quem já pediu antes. Os contactos não saem do dispositivo.
- **💬 WhatsApp** (ao lado do Lembrete): escolhe a quem respondes, quando há vários pedidos no voo, e a mensagem: a frase pronta “Há dias de sorte, houve lugares!” ou uma mensagem livre. Abre a conversa no WhatsApp com o número de *Quem pediu* (sem indicativo, 9 dígitos portugueses levam +351); sem número, escolhes o contacto no WhatsApp. Quem carrega em enviar és tu.
- **Histórico**: os voos passados com pedidos.
- **Lembrete no calendário**: depois de guardar um pedido aparece o botão *📅 Lembrete 1 h antes* (também em cada voo com pedidos). Cria um evento no calendário à hora de saída de calços, com alarme 1 h antes e a lista dos pedidos. No iPhone abre o ficheiro e toca em *Adicionar*. A app não consegue mudar nem apagar eventos no calendário: se o voo ou os pedidos mudarem, toca outra vez em *📅 Lembrete* e apaga o evento antigo à mão.
- **No Resumo**, ao abrir a app, aparecem os voos dos próximos 3 dias com pedidos e as matrículas por confirmar nesses voos (só nos voos com pedidos).
- **Aprovar é sempre possível.** A ordem de aprovação decide quem fica **Dentro** e quem **Excede** os jumpseats do avião; muda-se arrastando a pega ⠿ (ou com as setas). Até confirmar a matrícula do dia, a contagem usa a matrícula da escala e aparece como provisória.
- **Matrícula do dia**: o botão só fica activo 45 min antes da partida. A tabela de jumpseats por matrícula (FCAP MIS-FLD/CAB) dá os lugares; matrículas fora da tabela pedem os números.
- **Print de upgrade**: escolha o print do email *AMADEUS CMDR UPGRADE AUTHORIZED*. A app lê o texto da imagem no próprio telemóvel (a imagem não sai do dispositivo), mostra o que leu para confirmar e guarda voo, data, rota, passageiro e PNR. Se o voo está na escala fica no voo; se não, vai para **Os meus pedidos** (com o botão *É um voo meu* para assistências ou voos em folga).
- **Copiar lista**: texto com os aprovados por ordem, a matrícula e os lugares, com [EXCEDE] em quem fica de fora.
- **Regras**: regras de ocupação dos jumpseats e a tabela por matrícula.
- Os pedidos entram na cópia de segurança. Uma cópia da antiga app *Upgrades e Jumpseats* importa-se em *Mais › Importar*.

### Mais

![Importar e ANAC](img/14-mais-importar-anac.png)

- **Importar**: caderneta (XLS ou PDF), iCal, escala XLS, cópia `.json` e template `.xltx`. A app reconhece o tipo sozinha.
- **Importar** também lê a caderneta antiga do portal (sem coluna de data); se não conseguir, diz para usar a nova CV.
- **Caderneta ANAC**: verificações (avisos como a diferença nos Pré-Totais, um período da caderneta em falta, voos sem nome do comandante ou com tempos acima do total), **Gerar Excel ANAC** (o template da caderneta electrónica preenchido, com as fórmulas intactas e várias páginas se for preciso) e **PDF / imprimir**.
- **Exportar estatísticas**: Excel com todos os voos (observações, tags, ✓), escala e estatísticas por período.

![PDF ANAC](img/17-pdf-anac.png)

![Cópia de segurança](img/15-backup.png)

**Cópia de segurança**: *Exportar cópia* (com ou sem o template), *Importar cópia* (Juntar ou Substituir) e a data da última cópia exportada.

**Nomes da tripulação**: o iCal traz o nome e o número de cada colega. Por defeito a app guarda-os (para *Com quem mais voei* e a lista de pilotos de cada voo). Podes desligar **Guardar os nomes da tripulação** (apaga os já guardados e fica só a função, que chega para contar os pilotos de cada voo) ou ligar **Tirar os nomes das cópias de segurança** (ficam no dispositivo, mas não vão no `.json`).

![Definições](img/16-definicoes.png)

**Definições**: dados do piloto, posto (Comandante/Copiloto), qualificação de instrução, férias por ano, limites de assistências (ano e mês) e onde são feitas, base (feriado municipal), aniversário, regime alternativo de folgas, códigos de férias → tipo do AE, Funchal, tags, códigos da escala (o significado de cada código, editável), regras da função no simulador e tipos de avião.

### Tema e PC

![Tema escuro](img/18-tema-escuro.png)

O botão no canto superior direito alterna entre **Claro**, **Escuro** e **Sistema**. Também está no topo de *Mais*.

![PC](img/19-pc.png)

No computador, a navegação passa para uma barra lateral à esquerda.

---

### Actualizar a app

Em **Mais**, no fim, junto à versão, o botão **Procurar actualização** verifica se há uma versão nova e, se houver, actualiza logo. Quando há uma versão nova, também aparece um aviso no topo com o botão **Actualizar**. Actualizar só troca o código da app: os voos, as escalas e as definições ficam no dispositivo. Com rede fraca, a app abre com a versão guardada ao fim de 3 segundos.

## 3. Privacidade

- O site e o repositório **não têm dados pessoais**: nem voos, nem nomes de tripulantes, nem licenças. Os exemplos são fictícios.
- Os teus dados ficam só no browser do dispositivo. Se limpares os dados do site ou desinstalares a app, perdes-os, por isso **exporta cópias de segurança**.
- O ficheiro de cópia `.json` tem a tua vida profissional: guarda-o num sítio privado e não o publiques.
- Segurança: a app trata todos os ficheiros importados como não confiáveis (códigos de aeroporto só com letras e algarismos, cópias validadas antes de juntar), não deixa correr código de fora (política de segurança de conteúdo) e o leitor de PDF não executa código dos ficheiros.
