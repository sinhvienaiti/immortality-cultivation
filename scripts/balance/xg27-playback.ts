import { createMatchRunner, LOCAL_COMMANDS } from "../../src/app/match";
import type { ReplayEntry, ReplayHeader } from "../../src/content/types";

/** Feed only the bot's inputs. The match runner generates its own auto and ward commands. */
export function playback(header: ReplayHeader, body: ReplayEntry[]) {
  const runner = createMatchRunner(header);
  const { send, input, tick } = runner;
  let index = 0;
  runner.send = () => false;
  runner.input = () => {};
  runner.tick = () => {
    while (body[index]?.tick === runner.world.tick) {
      const e = body[index++]!;
      if ("local" in e) input(e.local);
      else if (!LOCAL_COMMANDS.has(e.command.type)) send(e.command);
    }
    tick();
  };
  return runner;
}
