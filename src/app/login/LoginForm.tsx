"use client";

import { login } from "@/app/actions/auth";
import { ActionForm } from "@/components/ActionForm";
import { Submit } from "@/components/FormStatus";
import { PasswordInput } from "@/components/PasswordInput";

export function LoginForm() {
  return (
    <ActionForm action={login}>
      <label>
        E-mail
        <input name="email" type="email" autoComplete="username" required autoFocus />
      </label>
      <label>
        Senha
        <PasswordInput name="password" autoComplete="current-password" required />
      </label>
      <label className="check">
        <input type="checkbox" name="lembrar" value="1" /> Lembrar neste navegador por 30 dias
      </label>
      <p className="wt-sub" style={{ margin: 0, fontSize: 12 }}>
        Marque só em computador de confiança. Depois de 3 senhas erradas, o acesso fica bloqueado por 15 minutos.
      </p>
      <Submit>Entrar</Submit>
    </ActionForm>
  );
}
