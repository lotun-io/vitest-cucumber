import type { Meta, StoryObj } from "@storybook/react-vite";

// TEMPORARY (dev only, remove with `features/dev/`): a story for `features/dev/errors.feature`'s
// failing scenarios, to see how Storybook's UI shows their errors. The example stays all green
// otherwise.
const meta = {
  title: "Dev/Errors",
  render: () => <p>Errors: see the Interactions panel</p>,
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {};
