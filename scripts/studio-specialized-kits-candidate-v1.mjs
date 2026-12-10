// Candidate: local planning documents, no commercial authorization, no storage or network.
import {studioBrandProfile} from './studio-brand-kit-candidate-v1.mjs';
import {packageStudioVerifiedLocalFiles} from './studio-local-integrity-candidate-v1.mjs';
const raw=[
 {
  "id": "restaurante",
  "title": "Restaurante Pro",
  "task": "Ficha de custo por lote",
  "label": "Prato",
  "fields": [
   "Porções produzidas",
   "Custo do lote (R$)",
   "Preço por porção (R$)"
  ],
  "types": [
   "n",
   "m",
   "m"
  ],
  "outputs": [
   "Custo estimado por porção",
   "Resultado do lote antes de outras despesas"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "portion"
 },
 {
  "id": "confeitaria",
  "title": "Confeitaria Pro",
  "task": "Compra de ingredientes em embalagens fechadas",
  "label": "Ingrediente (mesma unidade de medida)",
  "fields": [
   "Quantidade necessária",
   "Quantidade disponível",
   "Conteúdo por embalagem"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Embalagens a comprar",
   "Sobra após a produção"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "pack"
 },
 {
  "id": "barbearia",
  "title": "Barbearia Pro",
  "task": "Capacidade de atendimento por turno",
  "label": "Turno ou profissional",
  "fields": [
   "Minutos disponíveis",
   "Minutos por atendimento",
   "Preço por atendimento (R$)"
  ],
  "types": [
   "n",
   "n",
   "m"
  ],
  "outputs": [
   "Atendimentos possíveis",
   "Receita bruta potencial"
  ],
  "outTypes": [
   "n",
   "m"
  ],
  "op": "capacity"
 },
 {
  "id": "laboratorio-protese",
  "title": "Laboratório de Prótese Pro",
  "task": "Carga estimada de bancada",
  "label": "Tipo de trabalho (sem dados de pacientes)",
  "fields": [
   "Ordens pendentes",
   "Minutos por ordem",
   "Minutos disponíveis"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Minutos necessários",
   "Minutos acima da disponibilidade"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "work"
 },
 {
  "id": "oficina",
  "title": "Oficina Pro",
  "task": "Estimativa de mão de obra e peças",
  "label": "Serviço",
  "fields": [
   "Minutos de mão de obra",
   "Valor da hora (R$)",
   "Peças e materiais (R$)"
  ],
  "types": [
   "n",
   "m",
   "m"
  ],
  "outputs": [
   "Mão de obra estimada",
   "Total estimado"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "labor"
 },
 {
  "id": "comercio",
  "title": "Comércio Pro",
  "task": "Reposição de estoque mínimo",
  "label": "Produto",
  "fields": [
   "Estoque disponível",
   "Estoque mínimo desejado",
   "Custo unitário (R$)"
  ],
  "types": [
   "n",
   "n",
   "m"
  ],
  "outputs": [
   "Unidades para reposição",
   "Custo da reposição"
  ],
  "outTypes": [
   "n",
   "m"
  ],
  "op": "reorder"
 },
 {
  "id": "eventos",
  "title": "Eventos Pro",
  "task": "Reserva de credenciais e materiais",
  "label": "Categoria de participante",
  "fields": [
   "Participantes",
   "Reserva adicional (%)",
   "Unidades por pacote"
  ],
  "types": [
   "n",
   "p",
   "n"
  ],
  "outputs": [
   "Unidades planejadas",
   "Pacotes fechados"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "buffer"
 },
 {
  "id": "fotografia",
  "title": "Fotografia Pro",
  "task": "Planejamento de sessão e edição",
  "label": "Ensaio",
  "fields": [
   "Fotos a editar",
   "Minutos por foto",
   "Minutos reservados à sessão"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Minutos de edição",
   "Minutos totais"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "edit"
 },
 {
  "id": "artesanato",
  "title": "Artesanato Pro",
  "task": "Rendimento de material",
  "label": "Material (mesma unidade de medida)",
  "fields": [
   "Quantidade de material",
   "Consumo por peça",
   "Preço por peça (R$)"
  ],
  "types": [
   "n",
   "n",
   "m"
  ],
  "outputs": [
   "Peças possíveis",
   "Receita bruta potencial"
  ],
  "outTypes": [
   "n",
   "m"
  ],
  "op": "capacity"
 },
 {
  "id": "jardinagem",
  "title": "Jardinagem Pro",
  "task": "Planejamento de mudas",
  "label": "Canteiro",
  "fields": [
   "Mudas planejadas",
   "Reserva adicional (%)",
   "Mudas por bandeja"
  ],
  "types": [
   "n",
   "p",
   "n"
  ],
  "outputs": [
   "Mudas com reserva",
   "Bandejas"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "buffer"
 },
 {
  "id": "limpeza",
  "title": "Limpeza Pro",
  "task": "Consumo de produto por serviço",
  "label": "Produto (mesma unidade de medida)",
  "fields": [
   "Serviços previstos",
   "Consumo por serviço",
   "Conteúdo por embalagem"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Consumo total",
   "Embalagens necessárias"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "consume"
 },
 {
  "id": "reforma",
  "title": "Reforma Pro",
  "task": "Estimativa de compra de revestimento",
  "label": "Ambiente (áreas em dm²)",
  "fields": [
   "Área a revestir (dm²)",
   "Reserva adicional (%)",
   "Cobertura por caixa (dm²)"
  ],
  "types": [
   "n",
   "p",
   "n"
  ],
  "outputs": [
   "Área com reserva (dm²)",
   "Caixas necessárias"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "buffer"
 },
 {
  "id": "educacao",
  "title": "Educação Pro",
  "task": "Materiais para turmas",
  "label": "Material",
  "fields": [
   "Participantes",
   "Unidades por participante",
   "Unidades por pacote"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Unidades necessárias",
   "Pacotes fechados"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "consume"
 },
 {
  "id": "rural",
  "title": "Produtor Rural Pro",
  "task": "Planejamento de embalagens de insumos",
  "label": "Insumo (mesma unidade de medida)",
  "fields": [
   "Quantidade planejada",
   "Quantidade disponível",
   "Conteúdo por embalagem"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Embalagens a comprar",
   "Sobra planejada"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "pack"
 },
 {
  "id": "loja-online",
  "title": "Loja Online Pro",
  "task": "Cobertura de estoque e reposição",
  "label": "SKU",
  "fields": [
   "Estoque disponível",
   "Demanda diária estimada",
   "Dias de cobertura desejados"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Demanda no período",
   "Unidades a repor"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "coverage"
 },
 {
  "id": "assistencia",
  "title": "Assistência Técnica Pro",
  "task": "Fila de reparos e capacidade",
  "label": "Categoria de reparo",
  "fields": [
   "Ordens pendentes",
   "Minutos por ordem",
   "Minutos disponíveis"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Minutos necessários",
   "Minutos excedentes"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "work"
 },
 {
  "id": "grafica",
  "title": "Gráfica Pro",
  "task": "Planejamento de tiragem",
  "label": "Peça impressa",
  "fields": [
   "Exemplares desejados",
   "Reserva adicional (%)",
   "Exemplares por folha"
  ],
  "types": [
   "n",
   "p",
   "n"
  ],
  "outputs": [
   "Exemplares planejados",
   "Folhas necessárias"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "buffer"
 },
 {
  "id": "estetica-auto",
  "title": "Estética Automotiva Pro",
  "task": "Capacidade por período",
  "label": "Serviço",
  "fields": [
   "Minutos disponíveis",
   "Minutos por veículo",
   "Preço por veículo (R$)"
  ],
  "types": [
   "n",
   "n",
   "m"
  ],
  "outputs": [
   "Veículos possíveis",
   "Receita bruta potencial"
  ],
  "outTypes": [
   "n",
   "m"
  ],
  "op": "capacity"
 },
 {
  "id": "entregas",
  "title": "Entregas Pro",
  "task": "Estimativa de custo de combustível",
  "label": "Rota (distância em km inteiros)",
  "fields": [
   "Quilômetros previstos",
   "Rendimento (km/L inteiros)",
   "Preço do litro (R$)"
  ],
  "types": [
   "n",
   "n",
   "m"
  ],
  "outputs": [
   "Combustível estimado (mL, para cima)",
   "Custo estimado (R$)"
  ],
  "outTypes": [
   "n",
   "m"
  ],
  "op": "fuel"
 },
 {
  "id": "freelancer",
  "title": "Freelancer Pro",
  "task": "Estimativa de proposta por tempo",
  "label": "Entrega",
  "fields": [
   "Minutos de trabalho",
   "Valor da hora (R$)",
   "Despesas adicionais (R$)"
  ],
  "types": [
   "n",
   "m",
   "m"
  ],
  "outputs": [
   "Valor do tempo",
   "Total estimado"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "labor"
 },
 {
  "id": "padaria",
  "title": "Padaria Pro",
  "task": "Rendimento e custo de fornada",
  "label": "Produto",
  "fields": [
   "Unidades produzidas",
   "Custo da fornada (R$)",
   "Preço por unidade (R$)"
  ],
  "types": [
   "n",
   "m",
   "m"
  ],
  "outputs": [
   "Custo por unidade",
   "Resultado bruto da fornada"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "portion"
 },
 {
  "id": "pizzaria",
  "title": "Pizzaria Pro",
  "task": "Capacidade de produção do forno",
  "label": "Turno",
  "fields": [
   "Minutos disponíveis",
   "Minutos por fornada",
   "Pizzas por fornada"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Fornadas completas",
   "Pizzas possíveis"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "capacity"
 },
 {
  "id": "lancheria",
  "title": "Lancheria Pro",
  "task": "Ponto de equilíbrio por produto",
  "label": "Produto",
  "fields": [
   "Despesas fixas (R$)",
   "Preço unitário (R$)",
   "Custo variável unitário (R$)"
  ],
  "types": [
   "m",
   "m",
   "m"
  ],
  "outputs": [
   "Contribuição por unidade",
   "Unidades para cobrir despesas"
  ],
  "outTypes": [
   "m",
   "n"
  ],
  "op": "breakeven"
 },
 {
  "id": "sorveteria",
  "title": "Sorveteria Pro",
  "task": "Projeção de vendas e consumo",
  "label": "Sabor",
  "fields": [
   "Porções por dia",
   "Dias de venda",
   "Consumo por porção (g)"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Porções no período",
   "Consumo total (g)"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "volume"
 },
 {
  "id": "floricultura",
  "title": "Floricultura Pro",
  "task": "Formação de arranjos",
  "label": "Flores",
  "fields": [
   "Hastes disponíveis",
   "Hastes por arranjo",
   "Preço por arranjo (R$)"
  ],
  "types": [
   "n",
   "n",
   "m"
  ],
  "outputs": [
   "Arranjos possíveis",
   "Receita bruta potencial"
  ],
  "outTypes": [
   "n",
   "m"
  ],
  "op": "capacity"
 },
 {
  "id": "petshop",
  "title": "Pet Shop Pro",
  "task": "Reposição de mercadorias",
  "label": "Produto",
  "fields": [
   "Unidades disponíveis",
   "Demanda diária estimada",
   "Dias de cobertura"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Demanda no período",
   "Unidades a repor"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "coverage"
 },
 {
  "id": "banho-tosa",
  "title": "Banho e Tosa Pro",
  "task": "Capacidade de agenda",
  "label": "Serviço",
  "fields": [
   "Minutos disponíveis",
   "Minutos por atendimento",
   "Preço por atendimento (R$)"
  ],
  "types": [
   "n",
   "n",
   "m"
  ],
  "outputs": [
   "Atendimentos possíveis",
   "Receita bruta potencial"
  ],
  "outTypes": [
   "n",
   "m"
  ],
  "op": "capacity"
 },
 {
  "id": "salao-beleza",
  "title": "Salão de Beleza Pro",
  "task": "Comissão estimada por atendimento",
  "label": "Serviço",
  "fields": [
   "Receita bruta (R$)",
   "Comissão (%)",
   "Outros custos (R$)"
  ],
  "types": [
   "m",
   "p",
   "m"
  ],
  "outputs": [
   "Comissão estimada",
   "Saldo após comissão e custos"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "commission"
 },
 {
  "id": "manicure",
  "title": "Manicure Pro",
  "task": "Custo de materiais por atendimento",
  "label": "Material",
  "fields": [
   "Atendimentos previstos",
   "Consumo por atendimento",
   "Unidades por embalagem"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Consumo total",
   "Embalagens necessárias"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "consume"
 },
 {
  "id": "costura",
  "title": "Costura Pro",
  "task": "Rendimento de tecido",
  "label": "Tecido (cm)",
  "fields": [
   "Comprimento disponível (cm)",
   "Comprimento por peça (cm)",
   "Preço por peça (R$)"
  ],
  "types": [
   "n",
   "n",
   "m"
  ],
  "outputs": [
   "Peças possíveis",
   "Receita bruta potencial"
  ],
  "outTypes": [
   "n",
   "m"
  ],
  "op": "capacity"
 },
 {
  "id": "marcenaria",
  "title": "Marcenaria Pro",
  "task": "Compra de chapas por área",
  "label": "Material (dm²)",
  "fields": [
   "Área necessária (dm²)",
   "Reserva adicional (%)",
   "Área por chapa (dm²)"
  ],
  "types": [
   "n",
   "p",
   "n"
  ],
  "outputs": [
   "Área com reserva (dm²)",
   "Chapas necessárias"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "buffer"
 },
 {
  "id": "serralheria",
  "title": "Serralheria Pro",
  "task": "Compra de barras por comprimento",
  "label": "Perfil (cm)",
  "fields": [
   "Comprimento necessário (cm)",
   "Comprimento disponível (cm)",
   "Comprimento por barra (cm)"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Barras a comprar",
   "Sobra teórica de comprimento (cm)"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "pack"
 },
 {
  "id": "eletricista",
  "title": "Eletricista Pro",
  "task": "Orçamento de tempo e materiais",
  "label": "Serviço (sem dimensionamento elétrico)",
  "fields": [
   "Minutos previstos",
   "Valor por hora (R$)",
   "Materiais (R$)"
  ],
  "types": [
   "n",
   "m",
   "m"
  ],
  "outputs": [
   "Mão de obra estimada",
   "Total estimado"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "labor"
 },
 {
  "id": "encanador",
  "title": "Encanador Pro",
  "task": "Planejamento de deslocamento e serviço",
  "label": "Serviço",
  "fields": [
   "Minutos de deslocamento",
   "Minutos de serviço",
   "Valor da hora (R$)"
  ],
  "types": [
   "n",
   "n",
   "m"
  ],
  "outputs": [
   "Tempo total (min)",
   "Valor estimado do tempo"
  ],
  "outTypes": [
   "n",
   "m"
  ],
  "op": "timebill"
 },
 {
  "id": "pintor",
  "title": "Pintor Pro",
  "task": "Compra de tinta por área informada",
  "label": "Área (dm²)",
  "fields": [
   "Área total com demãos (dm²)",
   "Reserva adicional (%)",
   "Cobertura declarada por lata (dm²)"
  ],
  "types": [
   "n",
   "p",
   "n"
  ],
  "outputs": [
   "Área planejada (dm²)",
   "Latas necessárias"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "buffer"
 },
 {
  "id": "vidracaria",
  "title": "Vidraçaria Pro",
  "task": "Estimativa comercial por peça",
  "label": "Peça",
  "fields": [
   "Quantidade",
   "Preço unitário (R$)",
   "Custo unitário (R$)"
  ],
  "types": [
   "n",
   "m",
   "m"
  ],
  "outputs": [
   "Receita bruta",
   "Resultado antes de outras despesas"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "marginqty"
 },
 {
  "id": "hotelaria",
  "title": "Hotelaria Pro",
  "task": "Ocupação e receita por período",
  "label": "Categoria de quarto",
  "fields": [
   "Quartos disponíveis",
   "Diárias ocupadas por quarto (estimativa)",
   "Preço da diária (R$)"
  ],
  "types": [
   "n",
   "n",
   "m"
  ],
  "outputs": [
   "Diárias vendidas estimadas",
   "Receita bruta estimada"
  ],
  "outTypes": [
   "n",
   "m"
  ],
  "op": "volume"
 },
 {
  "id": "turismo",
  "title": "Turismo Pro",
  "task": "Custo de passeio por participante",
  "label": "Passeio",
  "fields": [
   "Participantes",
   "Custo total do passeio (R$)",
   "Preço individual (R$)"
  ],
  "types": [
   "n",
   "m",
   "m"
  ],
  "outputs": [
   "Custo por participante",
   "Resultado antes de outras despesas"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "portion"
 },
 {
  "id": "locacao",
  "title": "Locação Pro",
  "task": "Receita e custo por dias locados",
  "label": "Equipamento",
  "fields": [
   "Dias locados",
   "Diária recebida (R$)",
   "Custo diário (R$)"
  ],
  "types": [
   "n",
   "m",
   "m"
  ],
  "outputs": [
   "Receita bruta",
   "Resultado antes de outras despesas"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "marginqty"
 },
 {
  "id": "transportadora",
  "title": "Transportadora Pro",
  "task": "Custo estimado por quilômetro",
  "label": "Rota",
  "fields": [
   "Distância total (km)",
   "Custo variável por km (R$)",
   "Despesa fixa da viagem (R$)"
  ],
  "types": [
   "n",
   "m",
   "m"
  ],
  "outputs": [
   "Custo variável total",
   "Custo estimado da viagem"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "routecost"
 },
 {
  "id": "mudancas",
  "title": "Mudanças Pro",
  "task": "Planejamento de viagens por capacidade",
  "label": "Carga (kg, estimativa)",
  "fields": [
   "Carga total (kg)",
   "Capacidade declarada por viagem (kg)",
   "Custo por viagem (R$)"
  ],
  "types": [
   "n",
   "n",
   "m"
  ],
  "outputs": [
   "Viagens estimadas",
   "Custo estimado"
  ],
  "outTypes": [
   "n",
   "m"
  ],
  "op": "trips"
 },
 {
  "id": "estacionamento",
  "title": "Estacionamento Pro",
  "task": "Receita estimada por vaga",
  "label": "Período",
  "fields": [
   "Vagas disponíveis",
   "Horas pagas por vaga (estimativa)",
   "Valor por hora (R$)"
  ],
  "types": [
   "n",
   "n",
   "m"
  ],
  "outputs": [
   "Horas pagas estimadas",
   "Receita bruta estimada"
  ],
  "outTypes": [
   "n",
   "m"
  ],
  "op": "volume"
 },
 {
  "id": "lavanderia",
  "title": "Lavanderia Pro",
  "task": "Capacidade de ciclos",
  "label": "Máquina",
  "fields": [
   "Minutos disponíveis",
   "Minutos por ciclo",
   "Carga por ciclo (kg)"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Ciclos completos",
   "Carga processada (kg)"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "capacity"
 },
 {
  "id": "papelaria",
  "title": "Papelaria Pro",
  "task": "Reposição de estoque e orçamento",
  "label": "Produto",
  "fields": [
   "Estoque atual",
   "Estoque desejado",
   "Custo unitário (R$)"
  ],
  "types": [
   "n",
   "n",
   "m"
  ],
  "outputs": [
   "Unidades a repor",
   "Custo de compra"
  ],
  "outTypes": [
   "n",
   "m"
  ],
  "op": "reorder"
 },
 {
  "id": "produtor-conteudo",
  "title": "Criador de Conteúdo Pro",
  "task": "Carga de produção",
  "label": "Formato",
  "fields": [
   "Peças planejadas",
   "Minutos por peça",
   "Minutos disponíveis"
  ],
  "types": [
   "n",
   "n",
   "n"
  ],
  "outputs": [
   "Minutos necessários",
   "Minutos excedentes"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "work"
 },
 {
  "id": "marketing",
  "title": "Marketing Pro",
  "task": "Custo por resultado e saldo de campanha",
  "label": "Campanha",
  "fields": [
   "Resultados registrados",
   "Gasto realizado (R$)",
   "Orçamento total (R$)"
  ],
  "types": [
   "n",
   "m",
   "m"
  ],
  "outputs": [
   "Custo por resultado (arredondado para cima)",
   "Saldo de orçamento"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "campaign"
 },
 {
  "id": "associacao",
  "title": "Associação Pro",
  "task": "Estimativa de arrecadação e saldo",
  "label": "Período",
  "fields": [
   "Contribuições previstas",
   "Valor unitário (R$)",
   "Despesas previstas (R$)"
  ],
  "types": [
   "n",
   "m",
   "m"
  ],
  "outputs": [
   "Arrecadação prevista",
   "Saldo estimado"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "budget"
 },
 {
  "id": "feirante",
  "title": "Feirante Pro",
  "task": "Resultado estimado da venda",
  "label": "Produto",
  "fields": [
   "Unidades vendidas",
   "Preço unitário (R$)",
   "Custo unitário (R$)"
  ],
  "types": [
   "n",
   "m",
   "m"
  ],
  "outputs": [
   "Receita bruta",
   "Resultado antes de outras despesas"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "marginqty"
 },
 {
  "id": "reparos-celular",
  "title": "Reparo de Celular Pro",
  "task": "Orçamento de reparo",
  "label": "Serviço",
  "fields": [
   "Minutos técnicos",
   "Valor por hora (R$)",
   "Peças e materiais (R$)"
  ],
  "types": [
   "n",
   "m",
   "m"
  ],
  "outputs": [
   "Mão de obra estimada",
   "Total estimado"
  ],
  "outTypes": [
   "m",
   "m"
  ],
  "op": "labor"
 },
 {
  "id": "personalizados",
  "title": "Personalizados Pro",
  "task": "Tiragem e materiais",
  "label": "Encomenda",
  "fields": [
   "Unidades encomendadas",
   "Reserva adicional (%)",
   "Unidades por folha"
  ],
  "types": [
   "n",
   "p",
   "n"
  ],
  "outputs": [
   "Unidades planejadas",
   "Folhas necessárias"
  ],
  "outTypes": [
   "n",
   "n"
  ],
  "op": "buffer"
 }
];
export const STUDIO_SPECIALIZED_KITS=Object.freeze(raw.map(p=>Object.freeze({...p,fields:Object.freeze(p.fields),types:Object.freeze(p.types),outputs:Object.freeze(p.outputs),outTypes:Object.freeze(p.outTypes)})));
const find=id=>STUDIO_SPECIALIZED_KITS.find(p=>p.id===id);
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const clean=s=>{if(typeof s!=='string'||!s.trim()||s.length>100||/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(s))throw Error('INVALID_LABEL');for(const c of s){const n=c.codePointAt(0);if(n>=0xd800&&n<=0xdfff)throw Error('INVALID_LABEL');}return s.trim().normalize('NFC');};
const ceil=(a,b)=>{if(b<=0n)throw Error('ZERO_DIVISOR');return (a+b-1n)/b;};
const max=(a,b)=>a>b?a:b;
function compute(op,[a,b,c]){
 switch(op){
 case 'portion':return [ceil(b,a),a*c-b];
 case 'pack':{if(c===0n)throw Error('ZERO_DIVISOR');const n=ceil(max(0n,a-b),c);return [n,b+n*c-a];}
 case 'capacity':{if(b===0n)throw Error('ZERO_DIVISOR');const n=a/b;return [n,n*c];}
 case 'work':return [a*b,max(0n,a*b-c)];
 case 'labor':{const n=ceil(a*b,60n);return [n,n+c];}
 case 'reorder':{const n=max(0n,b-a);return [n,n*c];}
 case 'buffer':{const n=ceil(a*(10000n+b),10000n);return [n,ceil(n,c)];}
 case 'edit':return [a*b,a*b+c];
 case 'consume':return [a*b,ceil(a*b,c)];
 case 'coverage':return [b*c,max(0n,b*c-a)];
 case 'fuel':return [ceil(a*1000n,b),ceil(a*c,b)];
 case 'breakeven':{const contribution=b-c;if(contribution<=0n)throw Error('NONPOSITIVE_CONTRIBUTION');return [contribution,ceil(a,contribution)];}
 case 'volume':return [a*b,a*b*c];
 case 'commission':{const fee=ceil(a*b,10000n);return [fee,a-fee-c];}
 case 'timebill':return [a+b,ceil((a+b)*c,60n)];
 case 'marginqty':return [a*b,a*(b-c)];
 case 'routecost':return [a*b,a*b+c];
 case 'trips':{const n=ceil(a,b);return [n,n*c];}
 case 'campaign':return [ceil(b,a),c-b];
 case 'budget':return [a*b,a*b-c];
 default:throw Error('UNKNOWN_OPERATION');
 }
}
export function evaluateStudioSpecializedKit(id,rows){
 const profile=find(id);if(!profile||!Array.isArray(rows)||rows.length<1||rows.length>50)throw Error('INVALID_KIT');
 const result=rows.map(row=>{if(!exact(row,['label','values'])||!Array.isArray(row.values)||row.values.length!==3)throw Error('INVALID_ROW');const values=row.values.map((v,i)=>{const limit=profile.types[i]==='p'?10000:1000000;if(!Number.isSafeInteger(v)||v<0||v>limit)throw Error('INVALID_VALUE');return v;});const outputs=compute(profile.op,values.map(BigInt)).map(v=>{const n=Number(v);if(!Number.isSafeInteger(n))throw Error('RESULT_LIMIT');return n;});return Object.freeze({label:clean(row.label),values:Object.freeze(values),outputs:Object.freeze(outputs)});});
 return Object.freeze({profile,rows:Object.freeze(result)});
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,t)=>{if(t==='m'||t==='p'){const a=Math.abs(n);return (n<0?'-':'')+Math.floor(a/100)+','+String(a%100).padStart(2,'0');}return String(n);};
const display=(n,t)=>t==='m'?(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):t==='p'?fmt(n,t)+'%':n.toLocaleString('pt-BR');
const csvText=s=>'"'+(/^[\s\uFEFF]*[=+\-@]/u.test(s)?"'"+s:s).replace(/"/g,'""')+'"';
export function renderStudioSpecializedKit(input){
 if(!exact(input,['id','brand','rows']))throw Error('INVALID_INPUT');
 const b=studioBrandProfile(input.brand),{profile:p,rows}=evaluateStudioSpecializedKit(input.id,input.rows);
 const headings=[p.label,...p.fields,...p.outputs.map((s,i)=>s+(p.outTypes[i]==='m'&&!s.includes('(R$)')?' (R$)':''))];
 const csv='\uFEFF'+[headings.map(csvText).join(';'),...rows.map(r=>[csvText(r.label),...r.values.map((v,i)=>fmt(v,p.types[i])),...r.outputs.map((v,i)=>fmt(v,p.outTypes[i]))].join(';'))].join('\r\n')+'\r\n';
 const cells=rows.map(r=>'<tr><th scope="row">'+esc(r.label)+'</th>'+[...r.values.map((v,i)=>display(v,p.types[i])),...r.outputs.map((v,i)=>display(v,p.outTypes[i]))].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('');
 const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;"><title>'+esc(p.title)+'</title><style>*{box-sizing:border-box}body{margin:0;background:#f4f7f4;color:#172e24;font:15px/1.5 system-ui}main{max-width:1100px;padding:clamp(12px,3vw,32px);margin:auto}header{padding:24px;border-radius:18px;background:'+b.primary+';color:'+b.primaryInk+';border-bottom:6px solid '+b.accent+'}h1{margin:4px 0;font-size:clamp(24px,4vw,36px)}p{overflow-wrap:anywhere}.panel{margin-top:20px;background:white;border:1px solid #d7e4db;border-radius:12px;padding:16px}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;min-width:680px}th,td{padding:10px;text-align:right;border-bottom:1px solid #d7e4db;overflow-wrap:anywhere}th:first-child{text-align:left}thead{background:#eaf1ec}.note{color:#496159}@media print{@page{size:A4 landscape;margin:10mm}body{background:white}main{padding:0}.scroll{overflow:visible}table{min-width:0;font-size:10px}tr{break-inside:avoid}thead{display:table-header-group}}</style></head><body><main><header><p>'+esc(b.name)+' · TAMÃO STUDIO</p><h1>'+esc(p.title)+'</h1><p>'+esc(p.task)+'</p></header><section class="panel"><div class="scroll" tabindex="0" role="region" aria-label="Resultados"><table><thead><tr>'+headings.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+cells+'</tbody></table></div><p class="note">Controle interno. Estimativas baseadas exclusivamente nos dados informados; não incluem outros custos, impostos ou perdas não declarados. Confira as unidades e condições reais. Quantidades de embalagens e valores que exigem divisão são arredondados para cima; capacidade é arredondada para baixo. Não é documento fiscal nem orientação técnica especializada.</p></section></main></body></html>';
 return Object.freeze({profile:p,rows,html,csv});
}
export async function packageStudioSpecializedKit(input){
 const r=renderStudioSpecializedKit(input),id=r.profile.id;
 const result=await packageStudioVerifiedLocalFiles([{name:id+'.html',blob:new Blob([r.html],{type:'text/html;charset=utf-8'})},{name:id+'.csv',blob:new Blob([r.csv],{type:'text/csv;charset=utf-8'})}]);
 return Object.freeze({...result,name:'tamao-'+id+'-pro.zip',profile:r.profile,rows:r.rows});
}
