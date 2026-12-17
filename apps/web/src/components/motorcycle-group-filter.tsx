import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";

export const defaultMotorcycleGroup = "Street";

export function MotorcycleGroupFilter({ group, onChange }: { group: string; onChange: (group: string) => void }) {
  const groups = useQuery({
    queryKey: ["public-motorcycle-groups"],
    queryFn: async () => (await api.get<{ items: Array<{ id: string; value: string }> }>("/public/motorcycle-groups")).data.items,
  });

  return <div className="mt-6">
    <p className="text-xs font-bold uppercase tracking-wider text-muted">Grupos de motocicletas</p>
    <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar por grupo de motocicletas">
      {[{ id: "all", value: "", label: "Todos" }, { id: "street", value: defaultMotorcycleGroup, label: defaultMotorcycleGroup }, ...(groups.data ?? []).filter(({ value }) => value.toLocaleLowerCase("pt-BR") !== "street").map(({ id, value }) => ({ id, value, label: value }))].map(({ id, value, label }) => (
        <button key={id} type="button" aria-pressed={group === value} onClick={() => onChange(value)} className={`rounded-full border px-4 py-2 text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine ${group === value ? "border-pine bg-pine text-white" : "border-ink/15 bg-white text-ink hover:border-pine hover:text-pine"}`}>{label}</button>
      ))}
    </div>
    {groups.isLoading && <p className="mt-2 text-xs text-muted">Carregando grupos...</p>}
    {groups.isError && <p className="mt-2 text-xs text-red-700" role="alert">Não foi possível carregar todos os grupos. Tente novamente em instantes.</p>}
  </div>;
}
