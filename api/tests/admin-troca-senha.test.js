// Admin define a senha de qualquer outra conta (POST /api/usuarios/:id/senha).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import bcrypt from 'bcryptjs';

let contas, lote, auditado;

vi.mock('../src/db.js', () => ({
  query: async (texto, p = {}) => {
    if (/SELECT SenhaHash FROM dbo\.Usuario/.test(texto)) return contas[p.id] ? [contas[p.id]] : [];
    if (/SELECT UsuarioId, Nome, Email, Papel, EmpresaId FROM dbo\.Usuario/.test(texto)) return contas[p.id] ? [contas[p.id]] : [];
    if (/INSERT INTO dbo\.AuditoriaAcesso/.test(texto)) { auditado = p; return []; }
    return [];
  },
  getPool: async () => ({
    request() {
      const ins = {};
      const r = {
        input(nome, _tipo, valor) { ins[nome] = valor; return r; },
        async query(texto) { lote = { texto, ...ins }; return { rowsAffected: [1, 1] }; }
      };
      return r;
    }
  }),
  sql: { Int: 'Int', VarBinary: () => 'VarBinary', NVarChar: () => 'NVarChar', VarChar: () => 'VarChar' }
}));

process.env.JWT_SECRET = process.env.JWT_SECRET || 'chave-de-teste-com-mais-de-32-caracteres-ok';
const { default: rotas } = await import('../src/routes/usuarios.routes.js');

const ADMIN = { id: 1, email: 'admin@fullgas.com.br', papel: 'admin', empresaId: 1 };
function definir(id, body, user = ADMIN) {
  const a = express();
  a.use(express.json());
  a.use((req, _res, next) => { req.user = user; next(); });
  a.use('/api', rotas);
  return request(a).post(`/api/usuarios/${id}/senha`).send(body);
}

beforeEach(() => {
  lote = null; auditado = null;
  contas = {
    1: { UsuarioId: 1, Nome: 'ADMIN', Email: 'admin@fullgas.com.br', Papel: 'admin', EmpresaId: 1,
         SenhaHash: Buffer.from(bcrypt.hashSync('Senha-do-admin-2026', 4), 'utf8') },
    12: { UsuarioId: 12, Nome: 'CRISTIANO MOREIRA', Email: 'artmotoracing@gmail.com', Papel: 'cliente', EmpresaId: 3 },
    2: { UsuarioId: 2, Nome: 'OUTRO ADMIN', Email: 'outro@fullgas.com.br', Papel: 'admin', EmpresaId: 1 }
  };
});

describe('admin define a senha de outra conta', () => {
  it('grava o hash, derruba as sessões, queima os links pendentes e audita sem a senha', async () => {
    const r = await definir(12, { senha: 'Frase-nova-bem-longa-2026', senhaAdmin: 'Senha-do-admin-2026' });
    expect(r.status).toBe(200);
    expect(lote.id).toBe(12);
    expect(await bcrypt.compare('Frase-nova-bem-longa-2026', lote.hash.toString('utf8'))).toBe(true);
    expect(lote.texto).toMatch(/TokenVersion = TokenVersion \+ 1/);
    expect(lote.texto).toMatch(/UPDATE dbo\.SenhaReset SET UsadoEm/);
    await new Promise(res => setTimeout(res, 10));
    expect(auditado.acao).toBe('senha_definida_admin');
    expect(JSON.stringify(auditado)).not.toMatch(/Frase-nova/);
  });

  it('vale também para outro administrador', async () => {
    const r = await definir(2, { senha: 'Outra-frase-segura-9', senhaAdmin: 'Senha-do-admin-2026' });
    expect(r.status).toBe(200);
    expect(lote.id).toBe(2);
  });

  it('exige a senha do próprio admin', async () => {
    const r = await definir(12, { senha: 'Frase-nova-bem-longa-2026', senhaAdmin: 'errada' });
    expect(r.status).toBe(403);
    expect(lote).toBeNull();
  });

  it('aplica a regra de senha da conta alvo', async () => {
    const r = await definir(12, { senha: 'cristiano123', senhaAdmin: 'Senha-do-admin-2026' });
    expect(r.status).toBe(400);
    expect(r.body.erro).toMatch(/nome do usuário/);
    expect(lote).toBeNull();
  });

  it('cliente não pode usar a rota', async () => {
    const r = await definir(2, { senha: 'Frase-nova-bem-longa-2026', senhaAdmin: 'x' },
      { id: 12, papel: 'cliente', empresaId: 3 });
    expect(r.status).toBe(403);
    expect(lote).toBeNull();
  });

  it('não serve para a própria conta', async () => {
    const r = await definir(1, { senha: 'Frase-nova-bem-longa-2026', senhaAdmin: 'Senha-do-admin-2026' });
    expect(r.status).toBe(400);
    expect(lote).toBeNull();
  });

  it('usuário inexistente dá 404', async () => {
    const r = await definir(99, { senha: 'Frase-nova-bem-longa-2026', senhaAdmin: 'Senha-do-admin-2026' });
    expect(r.status).toBe(404);
  });
});
