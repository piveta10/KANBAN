"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  changePasswordAction,
  createUserAction,
  createVehicleAction,
  loginAction,
  saveFuelAction,
  saveReviewAction,
  setMaintenanceAction,
  toggleUserActiveAction,
  toggleVehicleActiveAction,
  updateUserAction,
  updateVehicleAction,
  resetUserPasswordAction,
} from "./actions";
import {
  REVIEW_ITEMS,
  formatCurrency,
  formatKm,
} from "@/lib/domain";

export function LoginForm() {
  return (
    <form className="login-card form" action={loginAction}>
      <label htmlFor="fibra">Fibra</label>
      <input
        id="fibra"
        name="fibra"
        inputMode="numeric"
        pattern="[0-9]+"
        autoComplete="username"
        required
        minLength={4}
        maxLength={30}
        placeholder="Número de registro"
      />
      <p className="hint">Seu número de registro de bombeiro.</p>
      <label htmlFor="password">Senha</label>
      <input
        id="password"
        name="password"
        type="password"
        minLength={4}
        maxLength={200}
        autoComplete="current-password"
        required
        placeholder="Digite sua senha"
      />
      <p className="hint">Mínimo de 4 caracteres.</p>
      <button className="btn login-submit" type="submit">Entrar</button>
      <p className="login-foot">
        Primeiro acesso: use a senha inicial informada pelo Admin. Se esqueceu a
        senha, solicite a redefinição ao administrador.
      </p>
    </form>
  );
}

export function PasswordChangeForm({
  isForced,
}: {
  isForced: boolean;
}) {
  return (
    <form className="card form" action={changePasswordAction}>
      <h2>{isForced ? "Defina sua nova senha" : "Alterar senha"}</h2>
      <p className="hint">
        {isForced
          ? "Por segurança, troque a senha inicial antes de continuar."
          : "Use ao menos quatro caracteres. A nova senha deve ser diferente da atual."}
      </p>
      <label htmlFor="currentPassword">Senha atual</label>
      <input
        id="currentPassword"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        minLength={4}
        required
      />
      <label htmlFor="nextPassword">Nova senha</label>
      <input
        id="nextPassword"
        name="nextPassword"
        type="password"
        autoComplete="new-password"
        minLength={4}
        required
      />
      <label htmlFor="confirmation">Confirme a nova senha</label>
      <input
        id="confirmation"
        name="confirmation"
        type="password"
        autoComplete="new-password"
        minLength={4}
        required
      />
      <div className="form-actions">
        <button className="btn" type="submit">Salvar senha</button>
      </div>
    </form>
  );
}

type PersonOption = {
  id: string;
  name: string;
  fibra: string;
};

export function ReviewForm({
  vehicleId,
  vehicleName,
  lastKm,
  role,
  people,
  previouslyReviewed,
}: {
  vehicleId: string;
  vehicleName: string;
  lastKm: number | null;
  role: "admin" | "motorista" | "estagiario";
  people: Array<PersonOption & { role: "motorista" | "estagiario" }>;
  previouslyReviewed: boolean;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [kmValue, setKmValue] = useState(lastKm?.toString() ?? "");
  const parsedKm = /^\d+$/.test(kmValue) ? Number(kmValue) : null;
  const kmDriven =
    parsedKm === null || lastKm === null ? null : parsedKm - lastKm;
  const decreasing = kmDriven !== null && kmDriven < 0;
  const over300 = kmDriven !== null && kmDriven > 300;
  const supervisorOptions = people.filter(
    (person) => person.role === "motorista",
  );
  const internOptions = people.filter(
    (person) => person.role === "estagiario",
  );

  return (
    <form className="card form" action={saveReviewAction}>
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <h2>Revisão — {vehicleName}</h2>
      {previouslyReviewed && (
        <div className="notice info">
          Esta VTR já foi revisada neste plantão. Você pode registrar outra
          revisão; o lançamento anterior permanecerá no histórico.
        </div>
      )}
      <div className="form-grid two">
        <div>
          <label className="field-label" htmlFor="reviewVehicle">Viatura</label>
          <input id="reviewVehicle" value={vehicleName} readOnly />
        </div>
        <div>
          <label className="field-label" htmlFor="reviewDriver">Motorista</label>
          <input
            id="reviewDriver"
            value={role === "estagiario" ? "Será selecionado pelo supervisor" : "Conta autenticada"}
            readOnly
          />
        </div>
      </div>
      {role === "estagiario" ? (
        <div>
          <label className="field-label" htmlFor="supervisorUserId">
            Motorista supervisor
          </label>
          <select id="supervisorUserId" name="supervisorUserId" required defaultValue="">
            <option value="" disabled>Selecione um motorista da sua unidade</option>
            {supervisorOptions.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name} · Fibra {person.fibra}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div>
          <label className="field-label" htmlFor="internUserId">
            Estagiário, se houver
          </label>
          <select id="internUserId" name="internUserId" defaultValue="">
            <option value="">Sem estagiário</option>
            {internOptions.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name} · Fibra {person.fibra}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="form-grid two">
        <div>
          <label className="field-label" htmlFor="reviewKm">KM atual</label>
          <input
            id="reviewKm"
            name="km"
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            required
            value={kmValue}
            onChange={(event) => setKmValue(event.target.value)}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="reviewKmDriven">KM rodado</label>
          <input id="reviewKmDriven" value={formatKm(kmDriven !== null && kmDriven >= 0 ? kmDriven : null)} readOnly />
        </div>
      </div>
      {decreasing && (
        <div className="error">O KM não pode ser menor que a última leitura ({lastKm}).</div>
      )}
      {over300 && (
        <div className="notice">A diferença é maior que 300 km. Confira o hodômetro antes de salvar.</div>
      )}
      <div className="form-grid two">
        <div>
          <label className="field-label" htmlFor="arlaPercent">Porcentagem de ARLA</label>
          <select id="arlaPercent" name="arlaPercent" defaultValue="100">
            {[100, 75, 50, 25].map((value) => (
              <option key={value} value={value}>{value}%</option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="coneCount">Quantidade de cones</label>
          <input
            id="coneCount"
            name="coneCount"
            type="number"
            inputMode="numeric"
            min="0"
            max="2147483647"
            step="1"
            defaultValue="0"
            required
          />
        </div>
      </div>
      <label className="field-label">Checklist de revisão</label>
      <div className="check-grid">
        {REVIEW_ITEMS.map((item) => {
          const answer = answers[item.key] ?? "sim";
          return (
            <div className="check-item" key={item.key}>
              <strong>{item.label}</strong>
              <select
                name={`check-${item.key}`}
                aria-label={item.label}
                value={answer}
                onChange={(event) =>
                  setAnswers((current) => ({
                    ...current,
                    [item.key]: event.target.value,
                  }))
                }
              >
                <option value="sim">Sim</option>
                <option value="nao">Não</option>
              </select>
              {answer === "nao" && (
                <textarea
                  name={`defect-${item.key}`}
                  required
                  minLength={2}
                  maxLength={1000}
                  placeholder={`Descreva o defeito: ${item.label.toLowerCase()}`}
                />
              )}
            </div>
          );
        })}
      </div>
      <label className="field-label" htmlFor="generalNotes">
        Observações gerais / outra falha
      </label>
      <textarea
        id="generalNotes"
        name="generalNotes"
        maxLength={2000}
        placeholder="Descreva outra falha ou observação"
      />
      <div className="form-actions">
        <Link className="btn secondary" href="/?tab=kanban">Cancelar</Link>
        <button className="btn" type="submit" disabled={decreasing}>
          Salvar revisão
        </button>
      </div>
    </form>
  );
}

export function FuelForm({
  vehicleId,
  vehicleName,
  fuelName,
  lastKm,
  lastRefuelKm,
  refuelLimitKm,
}: {
  vehicleId: string;
  vehicleName: string;
  fuelName: string;
  lastKm: number | null;
  lastRefuelKm: number | null;
  refuelLimitKm: number;
}) {
  const [kmValue, setKmValue] = useState(lastKm?.toString() ?? "");
  const [litersValue, setLitersValue] = useState("");
  const [totalValue, setTotalValue] = useState("");
  const metrics = useMemo(() => {
    const km = /^\d+$/.test(kmValue) ? Number(kmValue) : null;
    const liters = Number(litersValue.replace(",", "."));
    const total = Number(
      totalValue
        .trim()
        .replace(/[R$\s]/g, "")
        .replace(/\./g, "")
        .replace(",", "."),
    );
    const kmSinceFuel =
      km === null || lastRefuelKm === null ? null : km - lastRefuelKm;
    return {
      km,
      kmSinceFuel,
      price: liters > 0 && total > 0 ? total / liters : null,
      average:
        kmSinceFuel !== null && kmSinceFuel >= 0 && liters > 0
          ? kmSinceFuel / liters
          : null,
      decreasing: km !== null && lastKm !== null && km < lastKm,
    };
  }, [kmValue, litersValue, totalValue, lastKm, lastRefuelKm]);
  const warning =
    metrics.kmSinceFuel !== null &&
    metrics.kmSinceFuel >= refuelLimitKm;

  return (
    <form className="card form" action={saveFuelAction}>
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <h2>Novo abastecimento — {vehicleName}</h2>
      <div className="form-grid two">
        <div>
          <label className="field-label">Viatura</label>
          <input value={vehicleName} readOnly />
        </div>
        <div>
          <label className="field-label">Combustível</label>
          <input value={fuelName} readOnly />
        </div>
        <div>
          <label className="field-label" htmlFor="fuelKm">KM atual</label>
          <input
            id="fuelKm"
            name="km"
            type="number"
            min="0"
            step="1"
            required
            value={kmValue}
            onChange={(event) => setKmValue(event.target.value)}
          />
        </div>
        <div>
          <label className="field-label">KM desde o último abastecimento</label>
          <input value={formatKm(metrics.kmSinceFuel)} readOnly />
        </div>
        <div>
          <label className="field-label" htmlFor="fuelLiters">Litros</label>
          <input
            id="fuelLiters"
            name="liters"
            inputMode="decimal"
            type="number"
            min="0.001"
            step="0.001"
            required
            value={litersValue}
            onChange={(event) => setLitersValue(event.target.value)}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="fuelTotal">Valor total da nota</label>
          <input
            id="fuelTotal"
            name="total"
            inputMode="decimal"
            type="number"
            min="0.01"
            step="0.01"
            required
            value={totalValue}
            onChange={(event) => setTotalValue(event.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Preço por litro</label>
          <input
            value={metrics.price === null ? "—" : formatCurrency(Math.round(metrics.price * 100))}
            readOnly
          />
        </div>
        <div>
          <label className="field-label">Média de consumo</label>
          <input
            value={
              metrics.average === null
                ? "—"
                : `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(metrics.average)} km/l`
            }
            readOnly
          />
        </div>
      </div>
      {lastRefuelKm === null && (
        <div className="notice info">
          Primeiro abastecimento registrado: KM rodado e média ficarão
          disponíveis após o próximo abastecimento.
        </div>
      )}
      {warning && (
        <div className="notice">
          A VTR atingiu o limite de {refuelLimitKm} km desde o último
          abastecimento. Programe o abastecimento.
        </div>
      )}
      {metrics.decreasing && (
        <div className="error">O KM não pode ser menor que a última leitura ({lastKm}).</div>
      )}
      <div className="form-actions">
        <Link className="btn secondary" href="/?tab=kanban">Cancelar</Link>
        <button className="btn" type="submit" disabled={metrics.decreasing}>
          Salvar abastecimento
        </button>
      </div>
    </form>
  );
}

function UnitSelection({
  units,
  selectedUnitNumbers,
  idPrefix,
}: {
  units: Array<{ number: number; name: string }>;
  selectedUnitNumbers: number[];
  idPrefix: string;
}) {
  return (
    <fieldset className="unit-selector">
      <legend>Unidades vinculadas</legend>
      <div className="unit-options">
        {units.map((unit) => {
          const id = `${idPrefix}-${unit.number}`;
          return (
            <label className="unit-option" htmlFor={id} key={unit.number}>
              <input
                id={id}
                type="checkbox"
                name="unitNumbers"
                value={unit.number}
                defaultChecked={selectedUnitNumbers.includes(unit.number)}
              />
              {unit.name}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function CreateUserForm({
  units,
}: {
  units: Array<{ number: number; name: string }>;
}) {
  return (
    <form className="card form" action={createUserAction}>
      <input type="hidden" name="adminSection" value="users" />
      <h2>Cadastrar motorista ou estagiário</h2>
      <p className="hint">
        A senha inicial será a Fibra. A pessoa deverá alterá-la ao entrar pela primeira vez.
      </p>
      <label className="field-label" htmlFor="newUserName">Nome completo</label>
      <input id="newUserName" name="name" minLength={2} maxLength={140} required />
      <div className="form-grid two">
        <div>
          <label className="field-label" htmlFor="newUserFibra">Fibra</label>
          <input
            id="newUserFibra"
            name="fibra"
            inputMode="numeric"
            pattern="[0-9]{4,30}"
            minLength={4}
            maxLength={30}
            required
          />
        </div>
        <div>
          <div className="role-field">
            <span className="field-label">É estagiário?</span>
            <div className="role-options">
              <label className="role-option">
                <input type="radio" name="role" value="motorista" defaultChecked />
                Não — Motorista
              </label>
              <label className="role-option">
                <input type="radio" name="role" value="estagiario" />
                Sim — Estagiário
              </label>
            </div>
          </div>
        </div>
      </div>
      <UnitSelection
        units={units}
        selectedUnitNumbers={[1]}
        idPrefix="newUserUnit"
      />
      <p className="hint">Motorista pode ter mais de uma unidade. Estagiário deve ter apenas uma.</p>
      <div className="form-actions">
        <button className="btn" type="submit">Salvar cadastro</button>
      </div>
    </form>
  );
}

type AdminAccount = {
  id: string;
  name: string;
  fibra: string;
  role: "admin" | "motorista" | "estagiario";
  unitNumber: number | null;
  unitNumbers: number[];
  unitName: string | null;
  isMasterAdmin: boolean;
  active: boolean;
  forcePasswordChange: boolean;
};

export function UserEditForm({
  user,
  units,
  isMasterAdmin,
}: {
  user: AdminAccount;
  units: Array<{ number: number; name: string }>;
  isMasterAdmin: boolean;
}) {
  const [role, setRole] = useState(user.role);
  if (
    (user.isMasterAdmin && !isMasterAdmin) ||
    (user.role === "admin" && !isMasterAdmin)
  ) {
    return (
      <div className="admin-row">
        <div>
          <b>{user.name}</b>
          <span>
            Fibra {user.fibra} · {user.isMasterAdmin ? "Admin mestre" : "Administrador"}
            {" · "}{user.active ? "Ativo" : "Inativo"}
            {user.isMasterAdmin ? " · Conta protegida" : " · Apenas o mestre pode editar"}
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className="card form">
      <form action={updateUserAction}>
        <input type="hidden" name="userId" value={user.id} />
        <input type="hidden" name="adminSection" value="users" />
        <div className="form-grid two">
          <div>
            <label className="field-label">Nome</label>
            <input name="name" defaultValue={user.name} minLength={2} maxLength={140} required />
          </div>
          <div>
            <label className="field-label">Fibra</label>
            <input name="fibra" defaultValue={user.fibra} inputMode="numeric" pattern="[0-9]{4,30}" required />
          </div>
          <div>
            {user.isMasterAdmin ? (
              <div className="role-field">
                <span className="field-label">Função da conta</span>
                <p className="hint">Admin mestre — função protegida</p>
                <input type="hidden" name="role" value="admin" />
              </div>
            ) : (
              <div className="role-field">
                <span className="field-label">Função da conta</span>
                <div className="role-options">
                  <label className="role-option">
                    <input
                      type="radio"
                      name="role"
                      value="motorista"
                      checked={role === "motorista"}
                      onChange={() => setRole("motorista")}
                    />
                    Motorista
                  </label>
                  <label className="role-option">
                    <input
                      type="radio"
                      name="role"
                      value="estagiario"
                      checked={role === "estagiario"}
                      onChange={() => setRole("estagiario")}
                    />
                    Estagiário
                  </label>
                  {isMasterAdmin && (
                    <label className="role-option">
                      <input
                        type="radio"
                        name="role"
                        value="admin"
                        checked={role === "admin"}
                        onChange={() => setRole("admin")}
                      />
                      Administrador
                    </label>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
        {role !== "admin" && (
          <>
            <UnitSelection
              units={units}
              selectedUnitNumbers={
                user.unitNumbers.length
                  ? user.unitNumbers
                  : user.role === "admin"
                    ? []
                    : user.unitNumber === null
                      ? [1]
                      : [user.unitNumber]
              }
              idPrefix={`editUserUnit-${user.id}`}
            />
            <p className="hint">Motorista pode ter mais de uma unidade. Estagiário deve ter apenas uma.</p>
          </>
        )}
        {role === "admin" && (
          <p className="hint">Administradores têm acesso a todas as unidades. Somente o Admin mestre pode conceder essa função.</p>
        )}
        <div className="form-actions">
          <button className="btn small" type="submit">Salvar alterações</button>
        </div>
      </form>
      {user.isMasterAdmin ? (
        <p className="hint">
          A conta mestre não pode ser desativada nem ter a função alterada. Para trocar sua senha, use Meu perfil.
        </p>
      ) : (
        <div className="form-actions">
          <form action={toggleUserActiveAction}>
            <input type="hidden" name="userId" value={user.id} />
            <input type="hidden" name="adminSection" value="users" />
            <button className="btn secondary small" type="submit">
              {user.active ? "Desativar conta" : "Reativar conta"}
            </button>
          </form>
          <form action={resetUserPasswordAction}>
            <input type="hidden" name="userId" value={user.id} />
            <input type="hidden" name="adminSection" value="users" />
            <button className="btn secondary small" type="submit">Redefinir senha para Fibra</button>
          </form>
          {user.forcePasswordChange && (
            <span className="hint">Troca de senha pendente</span>
          )}
          <p className="hint">A redefinição restaura a senha para a Fibra e exige uma nova senha no próximo acesso.</p>
        </div>
      )}
    </div>
  );
}

export function UserDirectory({
  users,
  units,
  isMasterAdmin,
}: {
  users: AdminAccount[];
  units: Array<{ number: number; name: string }>;
  isMasterAdmin: boolean;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const pageSize = 25;
  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
  const filteredUsers = useMemo(
    () =>
      normalizedQuery
        ? users.filter((user) => {
            const assignedUnits = user.unitNumbers
              .map((number) => units.find((unit) => unit.number === number)?.name)
              .filter(Boolean)
              .join(" ");
            return `${user.name} ${user.fibra} ${user.role} ${assignedUnits}`
              .toLocaleLowerCase("pt-BR")
              .includes(normalizedQuery);
          })
        : users,
    [normalizedQuery, units, users],
  );
  const pageCount = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageUsers = filteredUsers.slice(
    currentPage * pageSize,
    (currentPage + 1) * pageSize,
  );
  const editingUser = users.find((user) => user.id === editingUserId);
  const firstResult = filteredUsers.length ? currentPage * pageSize + 1 : 0;
  const lastResult = Math.min((currentPage + 1) * pageSize, filteredUsers.length);

  return (
    <div className="account-directory">
      <div className="account-directory-tools">
        <label>
          Buscar por nome, Fibra ou unidade
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
              setEditingUserId(null);
            }}
            placeholder="Digite para localizar uma pessoa"
          />
        </label>
        <span className="muted">
          Exibindo {firstResult}–{lastResult} de {filteredUsers.length}
        </span>
      </div>
      {pageUsers.length ? (
        <ul className="account-list">
          {pageUsers.map((user) => {
            const assignedUnits = user.unitNumbers
              .map((number) => units.find((unit) => unit.number === number)?.name)
              .filter(Boolean)
              .join(", ");
            const isEditing = user.id === editingUserId;
            const roleName =
              user.role === "admin"
                ? user.isMasterAdmin
                  ? "Admin mestre"
                  : "Administrador"
                : user.role === "motorista"
                  ? "Motorista"
                  : "Estagiário";
            const canEdit = user.isMasterAdmin
              ? isMasterAdmin
              : user.role !== "admin" || isMasterAdmin;
            return (
              <li className="account-list-row" key={user.id}>
                <div className="account-list-info">
                  <b>{user.name}</b>
                  <span>
                    Fibra {user.fibra} · {roleName}
                    {" · "}{assignedUnits || "Sem unidade"}
                    {" · "}{user.active ? "Ativo" : "Inativo"}
                  </span>
                </div>
                {canEdit ? (
                  <button
                    className="btn secondary small"
                    type="button"
                    onClick={() => setEditingUserId(isEditing ? null : user.id)}
                    aria-expanded={isEditing}
                    aria-controls={isEditing ? "account-editor" : undefined}
                  >
                    {isEditing ? "Fechar" : "Editar"}
                  </button>
                ) : (
                  <span className="unit-pill">{user.isMasterAdmin ? "Mestre" : "Admin"}</span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="muted">Nenhuma pessoa encontrada.</p>
      )}
      <div className="account-pagination">
        <button
          className="btn secondary small"
          type="button"
          disabled={currentPage === 0}
          onClick={() => setPage(currentPage - 1)}
        >
          Anterior
        </button>
        <span className="muted">Página {currentPage + 1} de {pageCount}</span>
        <button
          className="btn secondary small"
          type="button"
          disabled={currentPage >= pageCount - 1}
          onClick={() => setPage(currentPage + 1)}
        >
          Próxima
        </button>
      </div>
      {editingUser && (
        <div className="account-editor" id="account-editor">
          <div className="title-row">
            <div><h2>Editar cadastro</h2><p>{editingUser.name} · Fibra {editingUser.fibra}</p></div>
            <button
              className="btn secondary small"
              type="button"
              onClick={() => setEditingUserId(null)}
            >
              Fechar
            </button>
          </div>
          <UserEditForm
            key={editingUser.id}
            user={editingUser}
            units={units}
            isMasterAdmin={isMasterAdmin}
          />
        </div>
      )}
    </div>
  );
}

export function CreateVehicleForm({
  units,
}: {
  units: Array<{ number: number; name: string }>;
}) {
  return (
    <form className="card form" action={createVehicleAction}>
      <input type="hidden" name="adminSection" value="fleet" />
      <h2>Cadastrar VTR</h2>
      <div className="form-grid two">
        <div>
          <label className="field-label" htmlFor="newVehicleName">Nome da viatura</label>
          <input id="newVehicleName" name="name" maxLength={50} required placeholder="Ex.: UCIR-75" />
        </div>
        <div>
          <label className="field-label" htmlFor="newVehicleUnit">Unidade</label>
          <select id="newVehicleUnit" name="unitNumber" defaultValue="1">
            {units.map((unit) => (
              <option key={unit.number} value={unit.number}>{unit.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="newVehicleFuel">Combustível</label>
          <select id="newVehicleFuel" name="fuel" defaultValue="diesel_s10">
            <option value="diesel_s10">Diesel S10</option>
            <option value="gasolina">Gasolina</option>
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="newVehicleLimit">Aviso para abastecer</label>
          <select id="newVehicleLimit" name="refuelLimitKm" defaultValue="100">
            <option value="100">100 km</option>
            <option value="200">200 km</option>
          </select>
        </div>
      </div>
      <div className="form-actions"><button className="btn" type="submit">Cadastrar VTR</button></div>
    </form>
  );
}

type AdminVehicle = {
  id: string;
  name: string;
  unitNumber: number;
  unitName: string;
  fuel: "gasolina" | "diesel_s10";
  refuelLimitKm: number;
  maintenanceAt: Date | null;
  maintenanceNote: string | null;
  active: boolean;
};

export function VehicleAdminForm({
  vehicle,
  units,
}: {
  vehicle: AdminVehicle;
  units: Array<{ number: number; name: string }>;
}) {
  return (
    <div className="card form">
      <form action={updateVehicleAction}>
        <input type="hidden" name="vehicleId" value={vehicle.id} />
        <input type="hidden" name="adminSection" value="fleet" />
        <div className="form-grid two">
          <div>
            <label className="field-label">Viatura</label>
            <input name="name" defaultValue={vehicle.name} maxLength={50} required />
          </div>
          <div>
            <label className="field-label">Unidade</label>
            <select name="unitNumber" defaultValue={vehicle.unitNumber}>
              {units.map((unit) => (
                <option key={unit.number} value={unit.number}>{unit.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">Combustível</label>
            <select name="fuel" defaultValue={vehicle.fuel}>
              <option value="diesel_s10">Diesel S10</option>
              <option value="gasolina">Gasolina</option>
            </select>
          </div>
          <div>
            <label className="field-label">Aviso de abastecimento</label>
            <select name="refuelLimitKm" defaultValue={vehicle.refuelLimitKm}>
              <option value="100">100 km</option>
              <option value="200">200 km</option>
            </select>
          </div>
        </div>
        <div className="form-actions"><button className="btn small" type="submit">Salvar VTR</button></div>
      </form>
      <div className="admin-row">
        <div>
          <b>{vehicle.maintenanceAt ? "Em manutenção" : "Fora de manutenção"}{!vehicle.active ? " · Inativa" : " · Ativa"}</b>
          {vehicle.maintenanceNote && <span>{vehicle.maintenanceNote}</span>}
        </div>
      </div>
      <form className="form-actions" action={toggleVehicleActiveAction}>
        <input type="hidden" name="vehicleId" value={vehicle.id} />
        <input type="hidden" name="adminSection" value="fleet" />
        <button className="btn secondary small" type="submit" disabled={Boolean(vehicle.maintenanceAt)}>
          {vehicle.active ? "Desativar VTR" : "Reativar VTR"}
        </button>
      </form>
      {vehicle.maintenanceAt ? (
        <form className="form-actions" action={setMaintenanceAction}>
          <input type="hidden" name="vehicleId" value={vehicle.id} />
          <input type="hidden" name="adminSection" value="fleet" />
          <input type="hidden" name="action" value="retorno" />
          <button className="btn secondary small" type="submit">Registrar retorno ao serviço</button>
        </form>
      ) : (
        <form className="form" action={setMaintenanceAction}>
          <input type="hidden" name="vehicleId" value={vehicle.id} />
          <input type="hidden" name="adminSection" value="fleet" />
          <input type="hidden" name="action" value="entrada" />
          <label className="field-label">Motivo da manutenção</label>
          <input name="note" minLength={3} maxLength={500} required placeholder="Informe o motivo" />
          <div className="form-actions"><button className="btn secondary small" type="submit">Alterar para manutenção</button></div>
        </form>
      )}
    </div>
  );
}

export function VehicleDirectory({
  vehicles,
  units,
}: {
  vehicles: AdminVehicle[];
  units: Array<{ number: number; name: string }>;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const pageSize = 25;
  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
  const filteredVehicles = useMemo(
    () =>
      normalizedQuery
        ? vehicles.filter((vehicle) => {
            const fuelName =
              vehicle.fuel === "gasolina" ? "gasolina" : "diesel s10";
            const status = vehicle.maintenanceAt
              ? "manutenção"
              : vehicle.active
                ? "ativa"
                : "inativa";
            return `${vehicle.name} ${vehicle.unitName} ${fuelName} ${status}`
              .toLocaleLowerCase("pt-BR")
              .includes(normalizedQuery);
          })
        : vehicles,
    [normalizedQuery, vehicles],
  );
  const pageCount = Math.max(1, Math.ceil(filteredVehicles.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageVehicles = filteredVehicles.slice(
    currentPage * pageSize,
    (currentPage + 1) * pageSize,
  );
  const editingVehicle = vehicles.find(
    (vehicle) => vehicle.id === editingVehicleId,
  );
  const firstResult = filteredVehicles.length ? currentPage * pageSize + 1 : 0;
  const lastResult = Math.min(
    (currentPage + 1) * pageSize,
    filteredVehicles.length,
  );

  return (
    <div className="vehicle-directory">
      <div className="vehicle-directory-tools">
        <label>
          Buscar por VTR, unidade, combustível ou status
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
              setEditingVehicleId(null);
            }}
            placeholder="Digite para localizar uma VTR"
          />
        </label>
        <span className="muted">
          Exibindo {firstResult}–{lastResult} de {filteredVehicles.length}
        </span>
      </div>
      {pageVehicles.length ? (
        <ul className="vehicle-list">
          {pageVehicles.map((vehicle) => {
            const isEditing = vehicle.id === editingVehicleId;
            return (
              <li className="vehicle-list-row" key={vehicle.id}>
                <div className="vehicle-list-info">
                  <b>{vehicle.name}</b>
                  <span>
                    {vehicle.unitName} · {vehicle.fuel === "gasolina" ? "Gasolina" : "Diesel S10"}
                    {" · "}{vehicle.refuelLimitKm} km ·{" "}
                    {vehicle.maintenanceAt
                      ? "Em manutenção"
                      : vehicle.active
                        ? "Ativa"
                        : "Inativa"}
                  </span>
                </div>
                <button
                  className="btn secondary small"
                  type="button"
                  onClick={() =>
                    setEditingVehicleId(isEditing ? null : vehicle.id)
                  }
                  aria-expanded={isEditing}
                  aria-controls={isEditing ? "vehicle-editor" : undefined}
                >
                  {isEditing ? "Fechar" : "Editar"}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="muted">Nenhuma VTR encontrada.</p>
      )}
      <div className="vehicle-pagination">
        <button
          className="btn secondary small"
          type="button"
          disabled={currentPage === 0}
          onClick={() => setPage(currentPage - 1)}
        >
          Anterior
        </button>
        <span className="muted">Página {currentPage + 1} de {pageCount}</span>
        <button
          className="btn secondary small"
          type="button"
          disabled={currentPage >= pageCount - 1}
          onClick={() => setPage(currentPage + 1)}
        >
          Próxima
        </button>
      </div>
      {editingVehicle && (
        <div className="vehicle-editor" id="vehicle-editor">
          <div className="title-row">
            <div>
              <h2>Editar VTR</h2>
              <p>{editingVehicle.name} · {editingVehicle.unitName}</p>
            </div>
            <button
              className="btn secondary small"
              type="button"
              onClick={() => setEditingVehicleId(null)}
            >
              Fechar
            </button>
          </div>
          <VehicleAdminForm vehicle={editingVehicle} units={units} />
        </div>
      )}
    </div>
  );
}
