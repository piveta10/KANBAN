import Link from "next/link";
import Image from "next/image";
import { logoutAction } from "./actions";
import {
  CreateUserForm,
  CreateVehicleForm,
  FuelForm,
  LoginForm,
  PasswordChangeForm,
  ReviewForm,
  UserDirectory,
  VehicleDirectory,
} from "./forms";
import {
  getCurrentUser,
} from "@/lib/auth";
import {
  getFuelHistory,
  getFuelMessage,
  getAssignedUnitsForUser,
  getReviewHistory,
  getReviewMessage,
  getUnitPeople,
  getUnits,
  getUsersForAdmin,
  getVehiclesForAdmin,
  getVehiclesForBoard,
  type HistoryFilters,
} from "@/lib/data";
import { getShiftWindow, formatCurrency, formatKm, formatLiters, TIME_ZONE } from "@/lib/domain";
import { whatsappHref } from "@/lib/messages";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

function value(params: SearchParams, key: string): string {
  const found = params[key];
  return typeof found === "string" ? found : "";
}

function formatTime(date: Date | null): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIME_ZONE,
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

const errorMessages: Record<string, string> = {
  session: "Sua sessão expirou. Entre novamente.",
  "invalid-login": "Fibra ou senha inválidos.",
  "admin-only": "Esta ação é exclusiva do Admin.",
  "drivers-only": "Esta ação está disponível para motorista ou estagiário.",
  "change-password": "Troque a senha inicial antes de continuar.",
  "password-length": "A senha deve ter pelo menos 4 caracteres.",
  "password-mismatch": "A confirmação não corresponde à nova senha.",
  "current-password": "A senha atual não confere.",
  "password-same": "A nova senha precisa ser diferente da atual.",
  "user-invalid": "Confira nome, Fibra, perfil e unidade.",
  "fibra-in-use": "Esta Fibra já está cadastrada.",
  "unit-invalid": "Selecione uma das dez unidades existentes.",
  "user-not-editable": "Conta administrativa não pode ser editada por este formulário.",
  "vehicle-invalid": "Confira os dados da VTR.",
  "vehicle-name-in-use": "Já existe uma VTR com esse nome nesta unidade.",
  "maintenance-note-required": "Informe o motivo da manutenção.",
  "vehicle-maintenance-active": "Registre o retorno ao serviço antes de inativar a VTR.",
  "review-validation": "Confira o KM, a ARLA, o checklist e os dados do supervisor.",
  "fuel-validation": "Confira o KM, os litros e o valor total do abastecimento.",
};

const noticeMessages: Record<string, string> = {
  "change-password": "A senha inicial deve ser alterada antes de continuar.",
  "password-changed": "Senha alterada com sucesso.",
  "user-created": "Conta criada. A senha inicial é a Fibra informada.",
  "user-updated": "Cadastro atualizado.",
  "password-reset": "Senha redefinida para a Fibra. A troca será exigida no próximo acesso.",
  "vehicle-created": "VTR cadastrada.",
  "vehicle-updated": "VTR atualizada.",
  "vehicle-status-updated": "Status de manutenção atualizado.",
};

function SetupRequired() {
  return (
    <main className="setup-card">
      <Image src="/assets/img/brasao-bvj.png" alt="" width={58} height={70} />
      <p className="unit-pill">AMBIENTE DE TESTE</p>
      <h1>Configure o banco Neon</h1>
      <p className="muted">
        Esta aplicação não usa o banco de produção da Escala. Para ativá-la,
        crie um banco Neon exclusivo e configure as variáveis de ambiente.
      </p>
      <p><code>DATABASE_URL</code> — connection string do banco Neon de teste.</p>
      <p><code>BOOTSTRAP_ADMIN_FIBRA</code>, <code>BOOTSTRAP_ADMIN_NAME</code> e <code>BOOTSTRAP_ADMIN_PASSWORD</code> — credenciais temporárias para criar o primeiro Admin.</p>
      <p className="hint">Consulte o README do projeto para executar as migrações e iniciar a aplicação.</p>
    </main>
  );
}

function getAdminSection(section: string): AdminSection {
  switch (section) {
    case "users":
    case "fleet":
    case "history":
      return section;
    default:
      return "overview";
  }
}

function SignedOut({ error }: { error: string }) {
  return (
    <main className="login-screen">
      <div className="login-brand">
        <Image src="/assets/img/brasao-bvj.png" alt="Brasão dos Bombeiros Voluntários de Joinville" width={82} height={100} priority />
        <b>Bombeiros Voluntários de Joinville</b>
        <span>Kanban Motorista</span>
      </div>
      <div className="login-card">
        <p className="unit-pill">AMBIENTE DE TESTE</p>
        {error && <p className="error">{errorMessages[error] ?? "Não foi possível entrar."}</p>}
        <LoginForm />
      </div>
    </main>
  );
}

function StatusBadge({ status }: { status: "disponivel" | "revisada" | "manutencao" }) {
  const label =
    status === "disponivel"
      ? "Disponível"
      : status === "revisada"
        ? "Revisada"
        : "Em manutenção";
  const className =
    status === "disponivel"
      ? "available"
      : status === "revisada"
        ? "reviewed"
        : "maintenance";
  return <span className={`badge ${className}`}>{label}</span>;
}

function VehicleCard({
  vehicle,
  canOperate,
}: {
  vehicle: Awaited<ReturnType<typeof getVehiclesForBoard>>[number];
  canOperate: boolean;
}) {
  return (
    <article className="vehicle-card">
      <div className="vehicle-head">
        <span className="vehicle-name">{vehicle.name}</span>
        <StatusBadge status={vehicle.status} />
      </div>
      <div className="vehicle-meta">
        {vehicle.unitName} · {vehicle.fuelName}<br />
        Última revisão: <b>{formatTime(vehicle.lastReviewAt)}</b>
        {vehicle.lastReviewName && <> · {vehicle.lastReviewName}</>}<br />
        Último KM: <b>{formatKm(vehicle.lastKm)}</b>
        {vehicle.status === "manutencao" && vehicle.maintenanceNote && (
          <><br />Motivo: <b>{vehicle.maintenanceNote}</b></>
        )}
      </div>
      {vehicle.fuelWarning && (
        <p className="notice">Atingiu {vehicle.refuelLimitKm} km desde o último abastecimento. Programe o abastecimento.</p>
      )}
      {canOperate && vehicle.status !== "manutencao" && (
        <div className="form-actions">
          <Link className="btn small" href={`/?tab=kanban&review=${vehicle.id}`}>Revisar VTR</Link>
          <Link className="btn secondary small" href={`/?tab=abastecimento&vehicle=${vehicle.id}`}>Abastecer</Link>
        </div>
      )}
    </article>
  );
}

function HistoryCard({
  kind,
  row,
}: {
  kind: "review" | "fuel";
  row:
    | Awaited<ReturnType<typeof getReviewHistory>>[number]
    | Awaited<ReturnType<typeof getFuelHistory>>[number];
}) {
  const isReview = kind === "review";
  const review = isReview ? row as Awaited<ReturnType<typeof getReviewHistory>>[number] : null;
  const fuel = !isReview ? row as Awaited<ReturnType<typeof getFuelHistory>>[number] : null;
  const id = isReview ? review!.id : fuel!.id;
  const message = isReview ? review!.whatsappMessage : fuel!.whatsappMessage;
  return (
    <div className="history-item">
      <div className="history-copy">
        <b>{isReview ? `${review!.vehicleName} · Revisão` : `${fuel!.vehicleName} · Abastecimento`}</b>
        <span>
          {formatTime(row.createdAt)} · {row.unitName} · {formatKm(row.km)}
          {isReview
            ? ` · ${review!.coneCount} cones · ARLA ${review!.arlaPercent}% · Motorista: ${review!.driverName}${review!.recordedByName !== review!.driverName ? ` · Registrado por: ${review!.recordedByName}` : ""}`
            : ` · ${formatLiters(fuel!.litersMilli)} L · ${formatCurrency(fuel!.totalCents)} · ${formatCurrency(Math.round(fuel!.totalCents / (fuel!.litersMilli / 1000)))}/L · ${fuel!.averageKmPerLiter ? `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(Number(fuel!.averageKmPerLiter))} km/l` : "média não calculada"} · ${fuel!.recordedByName}`}
        </span>
        {isReview && (
          <span>
            <br />{review!.internName ? `Estagiário: ${review!.internName}` : ""}
            {review!.generalNotes ? ` · ${review!.generalNotes}` : ""}
            {review!.defects ? ` · Defeitos: ${review!.defects}` : ""}
          </span>
        )}
      </div>
      <div className="history-actions">
        <Link className="btn secondary small" href={`/?tab=historico&message=${kind}:${id}`}>
          Prévia
        </Link>
        <a className="btn whatsapp small" href={whatsappHref(message)} target="_blank" rel="noopener noreferrer">
          Recriar mensagem
        </a>
      </div>
    </div>
  );
}

type AdminSection = "overview" | "users" | "fleet" | "history";

async function AdminPanel({
  filters,
  section,
  isMasterAdmin,
}: {
  filters: HistoryFilters;
  section: AdminSection;
  isMasterAdmin: boolean;
}) {
  const [unitList, fleet, board] = await Promise.all([
    getUnits(),
    getVehiclesForAdmin(),
    getVehiclesForBoard({ id: "", role: "admin", unitNumber: null }),
  ]);
  const [accountList, reviewHistory, fuelHistory] = await Promise.all([
    section === "users" || section === "history"
      ? getUsersForAdmin()
      : Promise.resolve([]),
    section === "history"
      ? getReviewHistory({ id: "", role: "admin" }, 30, filters)
      : Promise.resolve([]),
    section === "history"
      ? getFuelHistory({ id: "", role: "admin" }, 30, filters)
      : Promise.resolve([]),
  ]);

  const availableCount = board.filter((vehicle) => vehicle.status === "disponivel").length;
  const reviewedCount = board.filter((vehicle) => vehicle.status === "revisada").length;
  const maintenanceCount = fleet.filter(
    (vehicle) => vehicle.active && vehicle.maintenanceAt,
  ).length;
  const inactiveCount = fleet.filter((vehicle) => !vehicle.active).length;
  const sectionLinks: Array<{ id: AdminSection; label: string }> = [
    { id: "overview", label: "Visão geral" },
    { id: "users", label: "Motoristas e estagiários" },
    { id: "fleet", label: "Frota e VTRs" },
    { id: "history", label: "Históricos" },
  ];

  return (
    <section className="admin-panel">
      <div className="admin-sticky">
        <div className="admin-overview">
          <div className="title-row">
            <div><h1>Painel Admin</h1><p>Resumo da frota · todas as unidades</p></div>
          </div>
          <div className="kpi-grid">
            <div className="kpi"><span>Disponíveis</span><b>{availableCount}</b></div>
            <div className="kpi green"><span>Revisadas no plantão</span><b>{reviewedCount}</b></div>
            <div className="kpi red"><span>Em manutenção</span><b>{maintenanceCount}</b></div>
            <div className="kpi"><span>Inativas</span><b>{inactiveCount}</b></div>
          </div>
        </div>
        <nav className="admin-subnav" aria-label="Seções do painel administrativo">
          {sectionLinks.map((item) => (
            <Link
              key={item.id}
              className={`admin-subnav-link ${section === item.id ? "active" : ""}`}
              href={`/?tab=admin&adminSection=${item.id}`}
              aria-current={section === item.id ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
      {section === "overview" && (
        <section className="card">
          <h2>Frota por unidade</h2>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Unidade</th><th>Disponíveis</th><th>Revisadas no plantão</th><th>Em manutenção</th></tr></thead>
              <tbody>
                {unitList.map((unit) => {
                  const inUnit = board.filter((vehicle) => vehicle.unitNumber === unit.number);
                  return (
                    <tr key={unit.number}>
                      <td>{unit.name}</td>
                      <td>{inUnit.filter((vehicle) => vehicle.status === "disponivel").length}</td>
                      <td>{inUnit.filter((vehicle) => vehicle.status === "revisada").length}</td>
                      <td>{inUnit.filter((vehicle) => vehicle.status === "manutencao").length}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {section === "users" && (
        <>
          <CreateUserForm units={unitList} />
          <section className="card">
            <h2>Contas cadastradas</h2>
            <p className="hint">
              Edite nome, Fibra e unidades vinculadas. Para recuperar acesso, redefina a senha para a Fibra; a pessoa deverá criar uma nova senha no próximo login.
              {isMasterAdmin
                ? " Como Admin mestre, você também pode conceder ou retirar o perfil Administrador."
                : " Somente o Admin mestre pode conceder ou retirar o perfil Administrador."}
            </p>
            <UserDirectory
              users={accountList}
              units={unitList}
              isMasterAdmin={isMasterAdmin}
            />
          </section>
        </>
      )}
      {section === "fleet" && (
        <>
          <CreateVehicleForm units={unitList} />
          <section className="card">
            <h2>VTRs cadastradas</h2>
            <VehicleDirectory vehicles={fleet} units={unitList} />
          </section>
        </>
      )}
      {section === "history" && (
        <>
          <section className="card">
            <form className="form" action="/" method="get">
              <input type="hidden" name="tab" value="admin" />
              <input type="hidden" name="adminSection" value="history" />
              <div className="title-row">
                <div><h2>Filtrar históricos</h2><p>Por unidade, VTR e motorista que registrou</p></div>
              </div>
              <div className="form-grid two">
                <div>
                  <label className="field-label" htmlFor="historyUnit">Unidade</label>
                  <select id="historyUnit" name="unit" defaultValue={filters.unitNumber ?? ""}>
                    <option value="">Todas</option>
                    {unitList.map((unit) => <option key={unit.number} value={unit.number}>{unit.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor="historyVehicle">VTR</label>
                  <select id="historyVehicle" name="vehicle" defaultValue={filters.vehicleId ?? ""}>
                    <option value="">Todas</option>
                    {fleet.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.name} · {vehicle.unitName}</option>)}
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor="historyDriver">Motorista / estagiário relacionado</label>
                  <select id="historyDriver" name="driver" defaultValue={filters.userId ?? ""}>
                    <option value="">Todos</option>
                    {accountList.filter((account) => account.role !== "admin").map((account) => (
                      <option key={account.id} value={account.id}>{account.name} · Fibra {account.fibra}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="form-actions">
                <button className="btn small" type="submit">Aplicar filtros</button>
                <Link className="btn secondary small" href="/?tab=admin&adminSection=history">Limpar</Link>
              </div>
            </form>
          </section>
          <section className="card">
            <div className="title-row">
              <div><h2>Histórico de revisões</h2><p>Até 30 lançamentos recentes com os filtros selecionados</p></div>
              <div className="history-actions">
                <ExportButton kind="reviews" format="pdf" label="PDF" filters={filters} />
                <ExportButton kind="reviews" format="xlsx" label="Excel" filters={filters} />
              </div>
            </div>
            {reviewHistory.map((row) => <HistoryCard key={row.id} kind="review" row={row} />)}
            {reviewHistory.length === 0 && <p className="muted">Ainda não há revisões.</p>}
          </section>
          <section className="card">
            <div className="title-row">
              <div><h2>Histórico de abastecimentos</h2><p>Até 30 lançamentos recentes com os filtros selecionados</p></div>
              <div className="history-actions">
                <ExportButton kind="fuel" format="pdf" label="PDF" filters={filters} />
                <ExportButton kind="fuel" format="xlsx" label="Excel" filters={filters} />
              </div>
            </div>
            {fuelHistory.map((row) => <HistoryCard key={row.id} kind="fuel" row={row} />)}
            {fuelHistory.length === 0 && <p className="muted">Ainda não há abastecimentos.</p>}
          </section>
        </>
      )}
    </section>
  );
}

function ExportButton({
  kind,
  format,
  label,
  filters,
}: {
  kind: "reviews" | "fuel";
  format: "pdf" | "xlsx";
  label: string;
  filters: HistoryFilters;
}) {
  return (
    <form action={`/api/export/${kind}`} method="get">
      <input type="hidden" name="format" value={format} />
      {filters.unitNumber && <input type="hidden" name="unit" value={filters.unitNumber} />}
      {filters.vehicleId && <input type="hidden" name="vehicle" value={filters.vehicleId} />}
      {filters.userId && <input type="hidden" name="driver" value={filters.userId} />}
      <button className="btn secondary small" type="submit">{label}</button>
    </form>
  );
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  if (!process.env.DATABASE_URL) return <SetupRequired />;

  const user = await getCurrentUser();
  const error = value(params, "error");
  if (!user) return <SignedOut error={error} />;

  const tab = value(params, "tab") || "kanban";
  const adminSection = getAdminSection(value(params, "adminSection"));
  const notice = noticeMessages[value(params, "notice")] ?? "";
  if (user.forcePasswordChange) {
    return (
      <main className="login-screen">
        <div className="login-brand">
          <Image src="/assets/img/brasao-bvj.png" alt="" width={82} height={100} />
          <b>Bombeiros Voluntários de Joinville</b>
          <span>Kanban Motorista</span>
        </div>
        <div className="login-card">
          {error && <p className="error">{errorMessages[error] ?? "Confira os dados informados."}</p>}
          {notice && <p className="notice info">{notice}</p>}
          <PasswordChangeForm isForced />
        </div>
      </main>
    );
  }

  const board = await getVehiclesForBoard(user);
  const isAdmin = user.role === "admin";
  const canOperateVtr =
    isAdmin || user.role === "motorista" || user.role === "estagiario";
  const assignedUnits = !isAdmin
    ? await getAssignedUnitsForUser(user.id)
    : [];
  const unitSummary = isAdmin
    ? "Todas as unidades"
    : assignedUnits.length
      ? assignedUnits.map((unit) => unit.name).join(", ")
      : `Unidade ${user.unitNumber}`;
  const currentShift = getShiftWindow(new Date());
  const reviewTarget = board.find(
    (vehicle) => vehicle.id === value(params, "review"),
  );
  const fuelTarget = board.find(
    (vehicle) => vehicle.id === value(params, "vehicle"),
  );
  const unitPeople =
    canOperateVtr && reviewTarget
      ? await getUnitPeople(reviewTarget.unitNumber)
      : [];
  const history =
    tab === "historico" ? await getReviewHistory(user, 100) : [];
  const fuelHistory =
    tab === "historico" ? await getFuelHistory(user, 100) : [];
  const requestedUnit = Number(value(params, "unit"));
  const adminFilters: HistoryFilters = {
    ...(Number.isInteger(requestedUnit) && requestedUnit >= 1 && requestedUnit <= 10
      ? { unitNumber: requestedUnit }
      : {}),
    ...(value(params, "vehicle") ? { vehicleId: value(params, "vehicle") } : {}),
    ...(value(params, "driver") ? { userId: value(params, "driver") } : {}),
  };

  let savedMessage: string | null = null;
  const recordId = value(params, "record");
  const messageParam = value(params, "message");
  if (recordId || messageParam) {
    const [kind, messageId] = recordId
      ? [value(params, "saved"), recordId]
      : messageParam.split(":");
    if (kind === "review" && messageId) {
      savedMessage = await getReviewMessage(messageId, user);
    }
    if (kind === "fuel" && messageId) {
      savedMessage = await getFuelMessage(messageId, user);
    }
  }

  const statusFilter = value(params, "filter");
  const visibleVehicles = board.filter((vehicle) =>
    statusFilter ? vehicle.status === statusFilter : true,
  );

  return (
    <main className="app-shell">
      <header className="app-top">
        <div className="top-row">
          <div className="brand">
            <Image src="/assets/img/brasao-bvj.png" alt="Brasão dos Bombeiros Voluntários de Joinville" width={44} height={48} priority />
            <div>
              <b>Bombeiros Voluntários</b>
              <span>Joinville · {unitSummary}</span>
            </div>
          </div>
          <div className="top-user">
            <b>{user.name}</b>
            <span>{user.isMasterAdmin ? "Administrador mestre" : user.role === "admin" ? "Administrador" : user.role === "motorista" ? "Motorista" : "Estagiário"}</span>
          </div>
        </div>
      </header>

      <nav className="tabbar" aria-label="Navegação principal">
        <Link className={`tab ${tab === "kanban" ? "active" : ""}`} href="/?tab=kanban"><span className="tab-icon">▦</span><span>Kanban</span></Link>
        {canOperateVtr && <Link className={`tab ${tab === "abastecimento" ? "active" : ""}`} href="/?tab=abastecimento"><span className="tab-icon">⛽</span><span>Abastecimento</span></Link>}
        <Link className={`tab ${tab === "historico" ? "active" : ""}`} href="/?tab=historico"><span className="tab-icon">◷</span><span>Histórico</span></Link>
        {isAdmin && <Link className={`tab ${tab === "admin" ? "active" : ""}`} href="/?tab=admin"><span className="tab-icon">◈</span><span>Admin</span></Link>}
        <Link className={`tab ${tab === "perfil" ? "active" : ""}`} href="/?tab=perfil"><span className="tab-icon">◉</span><span>Perfil</span></Link>
      </nav>

      <div className="content">
        {error && <p className="error">{errorMessages[error] ?? "Confira os dados informados."}</p>}
        {notice && <p className="notice success">{notice}</p>}
        {savedMessage && (
          <section className="card">
            <div className="title-row">
              <div><h2>Registro salvo</h2><p>O lançamento foi guardado no histórico.</p></div>
            </div>
            <label className="field-label">Prévia da mensagem</label>
            <pre className="wa-preview">{savedMessage}</pre>
            <p className="hint">O WhatsApp abrirá com o texto pronto. Escolha um contato ou grupo e toque em enviar; o app não envia automaticamente.</p>
            <div className="form-actions">
              <a className="btn whatsapp" href={whatsappHref(savedMessage)} target="_blank" rel="noopener noreferrer">Abrir no WhatsApp</a>
              <Link className="btn secondary" href="/?tab=historico">Concluir</Link>
            </div>
          </section>
        )}

        {tab === "kanban" && (
          <section>
            <div className="title-row">
              <div><h1>Kanban de viaturas</h1><p>Plantão {currentShift.label} · 6:30 às 18:30 / 18:30 às 6:30</p></div>
              {canOperateVtr && <span className="unit-pill">{unitSummary}</span>}
            </div>
            <div className="status-tabs" aria-label="Filtrar viaturas">
              {[
                ["", "Todas"],
                ["disponivel", "Disponível"],
                ["revisada", "Revisadas"],
                ["manutencao", "Manutenção"],
              ].map(([filter, label]) => (
                <Link
                  key={filter}
                  className={`status-tab ${statusFilter === filter ? "active" : ""}`}
                  href={`/?tab=kanban${filter ? `&filter=${filter}` : ""}`}
                >
                  {label} <b>{board.filter((vehicle) => filter ? vehicle.status === filter : true).length}</b>
                </Link>
              ))}
            </div>
            {reviewTarget && canOperateVtr && (
              <ReviewForm
                vehicleId={reviewTarget.id}
                vehicleName={reviewTarget.name}
                lastKm={reviewTarget.lastKm}
                role={user.role}
                people={unitPeople.filter(
                  (person): person is typeof person & { role: "motorista" | "estagiario" } =>
                    person.role !== "admin",
                )}
                previouslyReviewed={reviewTarget.status === "revisada"}
              />
            )}
            {reviewTarget?.status === "manutencao" && (
              <p className="notice">VTR em manutenção não pode ser revisada.</p>
            )}
            {visibleVehicles.length ? (
              <div className="vehicle-grid">
                {visibleVehicles.map((vehicle) => (
                  <VehicleCard key={vehicle.id} vehicle={vehicle} canOperate={canOperateVtr} />
                ))}
              </div>
            ) : (
              <div className="card">
                <p className="muted">
                  {board.length === 0
                    ? isAdmin
                      ? "Nenhuma VTR cadastrada. Abra o painel Admin para cadastrar a frota de teste."
                      : "Nenhuma VTR ativa cadastrada para sua unidade. Peça ao Admin para cadastrar a frota."
                    : "Nenhuma VTR corresponde a este filtro."}
                </p>
                {isAdmin && <Link className="btn" href="/?tab=admin">Abrir painel Admin</Link>}
              </div>
            )}
          </section>
        )}

        {tab === "abastecimento" && canOperateVtr && (
          <section>
            <div className="title-row"><div><h1>Abastecimento</h1><p>Registro separado da revisão</p></div></div>
            {fuelTarget ? (
              <FuelForm
                vehicleId={fuelTarget.id}
                vehicleName={fuelTarget.name}
                fuelName={fuelTarget.fuelName}
                lastKm={fuelTarget.lastKm}
                lastRefuelKm={fuelTarget.lastFuelKm}
                refuelLimitKm={fuelTarget.refuelLimitKm}
              />
            ) : (
              <div className="card">
                <p className="muted">Escolha a VTR para registrar um abastecimento.</p>
                {board.filter((vehicle) => vehicle.status !== "manutencao").map((vehicle) => (
                  <div className="admin-row" key={vehicle.id}>
                    <div><b>{vehicle.name}</b><span>{vehicle.unitName} · {vehicle.fuelName} · limite {vehicle.refuelLimitKm} km</span></div>
                    <Link className="btn small" href={`/?tab=abastecimento&vehicle=${vehicle.id}`}>Selecionar</Link>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "historico" && (
          <section>
            <div className="title-row"><div><h1>{isAdmin ? "Histórico geral" : "Meu histórico"}</h1><p>Revisões e abastecimentos · últimos 100 registros</p></div></div>
            <section className="card">
              <h2>Revisões</h2>
              {history.map((row) => <HistoryCard key={row.id} kind="review" row={row} />)}
              {history.length === 0 && <p className="muted">Ainda não há revisões.</p>}
            </section>
            <section className="card">
              <h2>Abastecimentos</h2>
              {fuelHistory.map((row) => <HistoryCard key={row.id} kind="fuel" row={row} />)}
              {fuelHistory.length === 0 && <p className="muted">Ainda não há abastecimentos.</p>}
            </section>
            {messageParam && !savedMessage && (
              <p className="notice">Mensagem não encontrada ou sem permissão para acessá-la.</p>
            )}
          </section>
        )}

        {tab === "admin" && isAdmin && (
          <AdminPanel
            filters={adminFilters}
            section={adminSection}
            isMasterAdmin={user.isMasterAdmin}
          />
        )}

        {tab === "perfil" && (
          <section>
            <div className="title-row"><div><h1>Meu perfil</h1><p>Dados da conta</p></div></div>
            <section className="card">
              <p><b>{user.name}</b></p>
              <p className="muted">
                Fibra {user.fibra} · {user.isMasterAdmin ? "Administrador mestre" : user.role === "admin" ? "Administrador" : user.role === "motorista" ? "Motorista" : "Estagiário"}
                {canOperateVtr ? ` · ${unitSummary}` : ""}
              </p>
              <PasswordChangeForm isForced={false} />
            </section>
            <form action={logoutAction}>
              <button className="btn secondary full" type="submit">Sair</button>
            </form>
          </section>
        )}
      </div>
    </main>
  );
}
