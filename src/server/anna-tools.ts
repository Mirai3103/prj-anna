import { type InferUITools, jsonSchema, tool, type UIMessage } from "ai";

/** Two six-sided dice and their sum, as `roll_dice` returns them. */
export interface DiceRoll {
	dice: [number, number];
	total: number;
}

/**
 * The tools Anna can call. `random` returns a number in [0, 1) like `Math.random`; it is injected so
 * tests get fixed rolls.
 */
export function createAnnaTools({ random }: { random: () => number }) {
	const rollDie = () => Math.floor(random() * 6) + 1;

	return {
		roll_dice: tool({
			description:
				"Đổ hai viên xúc xắc sáu mặt thật và trả về từng viên cùng tổng. Dùng mỗi khi có người nhờ đổ xúc xắc.",
			inputSchema: jsonSchema<Record<string, never>>({
				type: "object",
				properties: {},
				additionalProperties: false,
			}),
			execute: async (): Promise<DiceRoll> => {
				const dice: [number, number] = [rollDie(), rollDie()];
				return { dice, total: dice[0] + dice[1] };
			},
		}),
	};
}

type AnnaTools = ReturnType<typeof createAnnaTools>;

/** A UI message in a Conversation with Anna, typed with her tools' parts. */
export type AnnaUIMessage = UIMessage<
	unknown,
	Record<string, never>,
	InferUITools<AnnaTools>
>;
