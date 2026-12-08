import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const api = vi.hoisted(() => vi.fn());
vi.mock("./saude.functions", () => ({ lerSaudeChatGPT: api }));
import { useSaudeChatGPT, avisarMudancaPlano } from "./useSaudeChatGPT";
const ativo = {
  selecionado: true,
  modelo: "modelo-teste",
  situacao: "ativo",
  ok: true,
  mensagem: "Plano ativo",
  atendimentoBloqueado: false,
};
beforeEach(() => api.mockReset());
afterEach(cleanup);
it("demo não consulta o cofre", () => {
  const { result } = renderHook(() => useSaudeChatGPT(false));
  expect(result.current).toBeUndefined();
  expect(api).not.toHaveBeenCalled();
});
it("atualiza após mudança, sem manter verde quando consulta falha", async () => {
  api.mockResolvedValue(ativo);
  const { result } = renderHook(() => useSaudeChatGPT(true));
  await waitFor(() => expect(result.current?.ok).toBe(true));
  api.mockRejectedValue(new Error("rede"));
  act(avisarMudancaPlano);
  await waitFor(() => expect(result.current).toMatchObject({ ok: false, situacao: "sem_leitura" }));
  api.mockResolvedValue({ ...ativo, ok: false, situacao: "cota" });
  act(avisarMudancaPlano);
  await waitFor(() => expect(result.current?.situacao).toBe("cota"));
});
it("resposta atrasada não sobrescreve a nova seleção", async () => {
  let antiga!: (v: unknown) => void;
  api
    .mockImplementationOnce(
      () =>
        new Promise((r) => {
          antiga = r;
        }),
    )
    .mockResolvedValue({ ...ativo, selecionado: false, ok: false });
  const { result } = renderHook(() => useSaudeChatGPT(true));
  act(avisarMudancaPlano);
  await waitFor(() => expect(result.current?.selecionado).toBe(false));
  await act(async () => antiga(ativo));
  expect(result.current?.selecionado).toBe(false);
});
