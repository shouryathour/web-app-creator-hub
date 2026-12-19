import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSenderAccounts } from "@/hooks/useLookups";
import { supabase } from "@/integrations/supabase/client";
import { invalidateTrackerQueries } from "@/lib/tracker-updates";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

export function SenderAccountSelect({ leadId, accountId }: { leadId: string; accountId: string | null }) {
  const qc = useQueryClient();
  const accounts = useSenderAccounts();
  const save = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from("leads")
        .update({ sender_account_id: id === "__none" ? null : id })
        .eq("id", leadId).select("id").single();
      if (error) throw error;
      return data;
    },
    onSuccess: async () => {
      await invalidateTrackerQueries(qc, ["leads"]);
      toast.success("Sender account updated");
    },
    onError: () => toast.error("Could not save the sender account. Please try again."),
  });
  return (
    <div>
      <Select value={accountId ?? "__none"} onValueChange={(id) => save.mutate(id)} disabled={accounts.isPending || accounts.isError || save.isPending}>
        <SelectTrigger aria-label="Sender account" className="h-8 w-full text-[12px]">
          <SelectValue placeholder="Select sender account" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__none">Select sender account</SelectItem>
          {(accounts.data ?? []).map((account) => (
            <SelectItem key={account.id} value={account.id}>
              {account.identifier ? `${account.label} · ${account.identifier}` : account.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {accounts.isError && <p role="alert" className="mt-1 text-[11px] text-negative">Could not load sending accounts.</p>}
      {accounts.isSuccess && !accounts.data.length && <p className="mt-1 text-[11px] text-muted-foreground">Add a sending account in Settings first.</p>}
    </div>
  );
}