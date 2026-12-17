"use client";

import { useState } from "react";
import { Plus, Trash, UserPlus, Shield, User as UserIcon, Check, SlidersHorizontal, Loader2, Save } from "lucide-react";
import { useStore, UserRole, UserAccount } from "@/lib/store-context";
import { Modal } from "@/components/ui/modal";
import {
    ALL_PERMISSIONS,
    ALL_PERMISSION_KEYS,
    PermissionKey,
    getDefaultPermissionsForRole,
    getUserPermissions,
} from "@/lib/permissions";

export function UserManager() {
    const { registeredUsers, registerUser, updateUser, removeUser, user: currentUser } = useStore();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
    const [saving, setSaving] = useState(false);

    // Form State
    const [formEmail, setFormEmail] = useState("");
    const [formPass, setFormPass] = useState("");
    const [formRole, setFormRole] = useState<UserRole>("common");
    const [formName, setFormName] = useState("");
    const [formPermissions, setFormPermissions] = useState<PermissionKey[]>(getDefaultPermissionsForRole("common"));

    const openCreateModal = () => {
        setEditingUser(null);
        setFormEmail("");
        setFormPass("");
        setFormName("");
        setFormRole("common");
        setFormPermissions(getDefaultPermissionsForRole("common"));
        setIsModalOpen(true);
    };

    const openEditModal = (u: UserAccount) => {
        setEditingUser(u);
        setFormEmail(u.email);
        setFormPass("");
        setFormName(u.name || "");
        setFormRole(u.role);
        setFormPermissions(getUserPermissions(u));
        setIsModalOpen(true);
    };

    const handleRoleChange = (nextRole: UserRole) => {
        setFormRole(nextRole);
        if (nextRole === "master") {
            setFormPermissions([...ALL_PERMISSION_KEYS]);
        } else if (!editingUser) {
            setFormPermissions(getDefaultPermissionsForRole(nextRole));
        }
    };

    const togglePermission = (key: PermissionKey) => {
        if (formRole === "master") return;
        setFormPermissions((prev) =>
            prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
        );
    };

    const handleSubmit = async () => {
        if (editingUser) {
            setSaving(true);
            try {
                const permsToSave = formRole === "master" ? [...ALL_PERMISSION_KEYS] : formPermissions;
                const ok = await updateUser(editingUser.email, {
                    name: formName.trim() || undefined,
                    role: formRole,
                    password: formPass.trim() ? formPass : undefined,
                    permissions: permsToSave,
                });
                if (ok) {
                    setIsModalOpen(false);
                }
            } finally {
                setSaving(false);
            }
            return;
        }

        if (!formEmail.trim() || !formPass.trim()) {
            return alert("Email e Senha são obrigatórios.");
        }

        const exists = registeredUsers.some((u) => u.email.toLowerCase() === formEmail.trim().toLowerCase());
        if (exists) {
            return alert("Já existe um usuário cadastrado com este e-mail.");
        }

        setSaving(true);
        try {
            await registerUser({
                email: formEmail.trim().toLowerCase(),
                password: formPass,
                role: formRole,
                name: formName.trim() || undefined,
                permissions: formRole === "master" ? [...ALL_PERMISSION_KEYS] : formPermissions,
            });
            setIsModalOpen(false);
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (email: string) => {
        if (email.toLowerCase() === currentUser?.email?.toLowerCase()) {
            alert("Você não pode remover seu próprio usuário!");
            return;
        }
        if (confirm(`Tem certeza que deseja remover ${email}?`)) {
            await removeUser(email);
        }
    };

    const getRoleLabel = (role: UserRole) => {
        if (role === "master") return "Admin Master";
        if (role === "operador") return "Operador";
        return "Comum";
    };

    return (
        <section className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg space-y-6 shadow-xs animate-in fade-in duration-300">
            <div className="flex flex-wrap justify-between items-center gap-4">
                <div>
                    <h2 className="font-headline text-headline-md text-light-on-surface">
                        Usuários e Permissões de Acesso
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                        Controle quem acessa a plataforma e quais telas cada usuário pode visualizar.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-2 px-gutter-md py-gutter-sm rounded bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-lg transition-colors"
                >
                    <UserPlus className="w-4 h-4" />
                    <span>Novo Usuário</span>
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
                {registeredUsers.map((u) => {
                    const effectivePerms = getUserPermissions(u);
                    const isSelf = u.email.toLowerCase() === currentUser?.email?.toLowerCase();

                    return (
                        <article
                            key={u.email}
                            className="bg-light-surface-container-low border border-light-outline-variant hover:border-light-primary rounded-md p-gutter-md flex flex-col gap-gutter-sm transition-colors"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div
                                        className={`p-2.5 rounded-full shrink-0 ${
                                            u.role === "master"
                                                ? "bg-light-primary-soft text-light-primary"
                                                : u.role === "operador"
                                                    ? "bg-warning-container text-on-warning-container"
                                                    : "bg-light-secondary-container text-light-on-secondary-container"
                                        }`}
                                    >
                                        {u.role === "master" ? <Shield size={18} /> : <UserIcon size={18} />}
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <h3 className="font-label text-label-lg text-light-on-surface truncate">
                                                {u.name || "Usuário"}
                                            </h3>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-bold tracking-wide ${
                                                    u.role === "master"
                                                        ? "bg-[#0037B0] text-white"
                                                        : u.role === "operador"
                                                            ? "bg-warning-container text-on-warning-container"
                                                            : "bg-light-surface border border-light-outline-variant text-light-on-surface-variant"
                                                }`}
                                            >
                                                {getRoleLabel(u.role)}
                                            </span>
                                        </div>
                                        <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                                            {u.email}
                                        </p>
                                    </div>
                                </div>

                                {!isSelf && (
                                    <button
                                        type="button"
                                        className="p-1.5 rounded text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container transition-colors shrink-0"
                                        onClick={() => handleDelete(u.email)}
                                        title="Remover usuário"
                                    >
                                        <Trash size={15} />
                                    </button>
                                )}
                            </div>

                            {/* Permissões visíveis no card */}
                            <div className="pt-2 border-t border-light-outline-variant/70 flex flex-col gap-1.5 flex-1">
                                <span className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant">
                                    Telas liberadas ({effectivePerms.length}/{ALL_PERMISSIONS.length})
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                    {u.role === "master" ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-success-container text-on-success-container text-[11px] font-semibold">
                                            <Check className="w-3 h-3" /> Acesso total ao sistema + Token UAZAPI
                                        </span>
                                    ) : effectivePerms.length === 0 ? (
                                        <span className="text-xs text-light-error font-medium">
                                            Nenhuma tela liberada
                                        </span>
                                    ) : (
                                        ALL_PERMISSIONS.filter((p) => effectivePerms.includes(p.key)).map((perm) => (
                                            <span
                                                key={perm.key}
                                                className="inline-flex items-center px-2 py-0.5 rounded bg-light-surface border border-light-outline-variant text-[11px] font-medium text-light-on-surface"
                                            >
                                                {perm.shortLabel}
                                            </span>
                                        ))
                                    )}
                                </div>
                            </div>

                            <div className="pt-2 border-t border-light-outline-variant/70">
                                <button
                                    type="button"
                                    onClick={() => openEditModal(u)}
                                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant bg-light-surface hover:border-light-primary hover:bg-light-primary-soft text-light-on-surface hover:text-light-primary font-label text-label-sm transition-colors"
                                >
                                    <SlidersHorizontal className="w-3.5 h-3.5" />
                                    <span>Editar Usuário &amp; Permissões</span>
                                </button>
                            </div>
                        </article>
                    );
                })}
            </div>

            {/* Create / Edit Permissions Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingUser ? `Editar Usuário — ${editingUser.name || editingUser.email}` : "Novo Usuário"}
                className="max-w-2xl"
            >
                <div className="space-y-5 max-h-[78vh] overflow-y-auto pr-1 custom-scrollbar">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="font-label text-label-sm uppercase text-light-on-surface-variant">Nome</label>
                            <input
                                value={formName}
                                onChange={(e) => setFormName(e.target.value)}
                                placeholder="Ex: João Silva"
                                className="w-full h-10 rounded border border-light-outline-variant bg-light-surface-container-low px-3 text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="font-label text-label-sm uppercase text-light-on-surface-variant">Email</label>
                            <input
                                value={formEmail}
                                onChange={(e) => setFormEmail(e.target.value)}
                                placeholder="usuario@empresa.com"
                                type="email"
                                disabled={!!editingUser}
                                className="w-full h-10 rounded border border-light-outline-variant bg-light-surface-container-low px-3 text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="font-label text-label-sm uppercase text-light-on-surface-variant">
                                {editingUser ? "Nova Senha (opcional)" : "Senha"}
                            </label>
                            <input
                                value={formPass}
                                onChange={(e) => setFormPass(e.target.value)}
                                placeholder={editingUser ? "Deixe em branco para manter" : "••••••••"}
                                type="password"
                                className="w-full h-10 rounded border border-light-outline-variant bg-light-surface-container-low px-3 text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="font-label text-label-sm uppercase text-light-on-surface-variant">Perfil Base</label>
                            <select
                                className="w-full h-10 rounded border border-light-outline-variant bg-light-surface-container-low px-3 text-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                                value={formRole}
                                onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                            >
                                <option value="common">Comum (Designer / Equipe)</option>
                                <option value="operador">Operador (Estoque / Veículos)</option>
                                <option value="master">Admin Master (Acesso Total)</option>
                            </select>
                        </div>
                    </div>

                    {/* Permissões por Tela */}
                    <div className="space-y-3 pt-3 border-t border-light-outline-variant">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h3 className="font-title text-title-md text-light-on-surface">
                                    Permissões de Telas no Sistema
                                </h3>
                                <p className="font-body text-body-sm text-light-on-surface-variant">
                                    Escolha exatamente o que este usuário pode ver e acessar no menu lateral.
                                </p>
                            </div>
                            {formRole !== "master" && (
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => setFormPermissions([...ALL_PERMISSION_KEYS])}
                                        className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container text-[11px] font-semibold text-light-on-surface transition-colors"
                                    >
                                        Marcar tudo
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFormPermissions(getDefaultPermissionsForRole(formRole))}
                                        className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface hover:bg-light-surface-container text-[11px] font-semibold text-light-primary transition-colors"
                                    >
                                        Padrão
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFormPermissions([])}
                                        className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface hover:bg-light-error-container text-[11px] font-semibold text-light-error transition-colors"
                                    >
                                        Limpar
                                    </button>
                                </div>
                            )}
                        </div>

                        {formRole === "master" ? (
                            <div className="p-3.5 rounded-md bg-light-primary-soft border border-light-secondary-container text-light-on-primary-soft text-xs font-medium">
                                Usuários com perfil <strong>Admin Master</strong> possuem acesso irrestrito a todas as telas do sistema, além de configuração exclusiva do <strong>Token UAZAPI</strong>.
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {ALL_PERMISSIONS.map((perm) => {
                                    const checked = formPermissions.includes(perm.key);
                                    return (
                                        <label
                                            key={perm.key}
                                            className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors select-none ${
                                                checked
                                                    ? "bg-light-primary-soft border-light-primary"
                                                    : "bg-light-surface-container-low border-light-outline-variant hover:border-light-outline"
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => togglePermission(perm.key)}
                                                className="mt-0.5 h-4 w-4 rounded border-light-outline text-[#0037B0] focus:ring-light-primary"
                                            />
                                            <div className="min-w-0">
                                                <p className="font-label text-label-sm text-light-on-surface leading-tight">
                                                    {perm.label}
                                                </p>
                                                <p className="font-body text-[11px] text-light-on-surface-variant mt-0.5 leading-snug">
                                                    {perm.description}
                                                </p>
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="flex justify-end pt-3 border-t border-light-outline-variant gap-2">
                        <button
                            type="button"
                            onClick={() => setIsModalOpen(false)}
                            className="px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={handleSubmit}
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-sm transition-colors disabled:opacity-50"
                        >
                            {saving ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : editingUser ? (
                                <Save className="w-4 h-4" />
                            ) : (
                                <Plus className="w-4 h-4" />
                            )}
                            <span>{editingUser ? "Salvar Alterações" : "Cadastrar Usuário"}</span>
                        </button>
                    </div>
                </div>
            </Modal>
        </section>
    );
}
