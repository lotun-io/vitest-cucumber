// Whether Storybook's Interactions panel holds the running play (its "back" and "next" buttons: the
// play waits before its next call until a click). It holds a call that's no step's: in a step's code it
// never does, in a hook's (a `userEvent.click()` there) it does, so the hook's limit starts again once it
// goes on (the runtime's `isPaused`, `./host.ts`). Read off what Storybook's instrumenter tells the panel
// at each change (not a public API): a call waits (`pausedAt`) and "next" may be clicked. The preview
// only.
import { addons } from "storybook/preview-api";

/** The instrumenter's event for the panel (its `EVENTS.SYNC`). */
const sync = "storybook/instrumenter/sync";

/** What the event says, as read here. */
interface PanelState {
  controlStates: { next: boolean };
  /** The id of the call waiting. */
  pausedAt?: string;
}

/** Follows the page's panel, from now: whether it holds the play. */
export const panelPauses = () => {
  let paused = false;
  void addons.ready().then((channel) => {
    channel.on(sync, ({ controlStates, pausedAt }: PanelState) => {
      paused = controlStates.next && pausedAt !== undefined;
    });
  });
  return () => paused;
};
