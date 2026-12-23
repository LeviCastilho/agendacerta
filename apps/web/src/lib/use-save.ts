import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "./toast";

type Options<Data, Input> = {
  send: (input: Input) => Promise<Data>;
  /** Frase do aviso de sucesso. */
  done: string;
  onDone?: (data: Data) => void;
};

/** Grava uma mudança do painel, atualiza o que está na tela e avisa que deu certo. */
export function useSave<Data, Input = void>({ send, done, onDone }: Options<Data, Input>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: async (data) => {
      // Agenda, horários livres e histórico dependem uns dos outros. Atualizar todos é mais
      // seguro que lembrar, em cada tela, quem depende de quem.
      await queryClient.invalidateQueries();
      toast(done);
      onDone?.(data);
    },
  });
}
