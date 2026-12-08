// Configuração do build: TanStack Start (React com renderização no servidor) compilado para um
// servidor Node (Nitro, preset node_server), com Tailwind 4 e o atalho "@" para src/.
import { defineConfig, loadEnv, type PluginOption } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";
import viteReact from "@vitejs/plugin-react";

// O plugin de ambiente do TanStack lê a raiz mesmo quando o Vite recebe envDir:false.
function semDotenv(plugins: PluginOption[]): PluginOption[] {
  return plugins.map((plugin): PluginOption => {
    if (Array.isArray(plugin)) return semDotenv(plugin);
    if (plugin && "name" in plugin && plugin.name === "tanstack-start-core:load-env") return false;
    return plugin;
  });
}

export default defineConfig(({ command, mode }) => {
  // As variáveis VITE_* (URL e chave pública do Supabase) entram no código do navegador.
  const isolado = process.env["JANETE_AMBIENTE_TESTE_LOCAL"] === "1";
  const cacheDir = process.env["JANETE_CACHE_VITE_DIR"];
  if (
    isolado &&
    (!cacheDir ||
      !process.env["VITE_SUPABASE_URL"] ||
      !process.env["VITE_SUPABASE_PUBLISHABLE_KEY"])
  ) {
    throw new Error("Ambiente de teste incompleto. Execute a preparação local.");
  }
  const env = isolado
    ? {
        VITE_SUPABASE_URL: process.env["VITE_SUPABASE_URL"],
        VITE_SUPABASE_PUBLISHABLE_KEY: process.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
      }
    : loadEnv(mode, process.cwd(), "VITE_");
  const define = Object.fromEntries(
    Object.entries(env).map(([chave, valor]) => [
      `import.meta.env.${chave}`,
      JSON.stringify(valor),
    ]),
  );

  const start = tanstackStart({
    importProtection: {
      behavior: "error",
      client: { files: ["**/server/**"], specifiers: ["server-only"] },
    },
    server: { entry: "server" },
  });
  return {
    ...(isolado ? { envDir: false as const, cacheDir: cacheDir! } : {}),
    define,
    css: { transformer: "lightningcss" },
    resolve: {
      alias: { "@": `${process.cwd()}/src` },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
      ],
    },
    server: {
      host: isolado ? "127.0.0.1" : "::",
      port: 8080,
      ...(isolado
        ? { headers: { "X-Janete-Projeto-Local": process.env["JANETE_PROJETO_TESTE_LOCAL"] ?? "" } }
        : {}),
    },
    plugins: [
      tailwindcss(),
      isolado ? semDotenv(start) : start,
      ...(command === "build" ? [nitro({ preset: "node_server" })] : []),
      viteReact(),
    ],
  };
});
