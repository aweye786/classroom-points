import { useState } from 'preact/hooks';
import { LIMITS } from '../domain/limits';
import { looksLikeFullName, splitNames } from '../domain/text';
import { GROUP_LIMIT_MESSAGE, type Controller } from '../controller';

export function AddGroupForm({ controller }: { controller: Controller }) {
  const [name, setName] = useState('');
  return (
    <form
      class="row"
      onSubmit={(event) => {
        event.preventDefault();
        if (controller.addGroup(name)) setName('');
        else if (controller.getSnapshot().data.groups.length >= LIMITS.groups) {
          controller.announce(GROUP_LIMIT_MESSAGE);
        } else controller.announce('Type a name for the group.');
      }}
    >
      <label class="field grow">
        <span>New group name</span>
        <input
          value={name}
          maxLength={LIMITS.nameLength}
          autoComplete="off"
          onInput={(event) => setName(event.currentTarget.value)}
        />
      </label>
      <button type="submit" class="primary">
        Add group
      </button>
    </form>
  );
}

export function AddPupilsForm({ controller, groupId }: { controller: Controller; groupId: string }) {
  const [value, setValue] = useState('');
  const names = splitNames(value, LIMITS.nameLength);
  const fullName = names.find(looksLikeFullName);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!names.length) {
          controller.announce('Type at least one name.');
          return;
        }
        // All or nothing: adding only the names that fit would lose the rest without saying which.
        const group = controller.getSnapshot().data.groups.find((g) => g.id === groupId);
        const room = LIMITS.pupilsPerGroup - (group?.pupils.length ?? 0);
        if (names.length > room) {
          const left = room > 0 ? ` This one has room for ${room} more.` : '';
          controller.announce(
            `A group can hold ${LIMITS.pupilsPerGroup} pupils.${left} None were added.`,
          );
          return;
        }
        const pupils = names.map((name) => ({ id: controller.newId(), name }));
        const message =
          names.length === 1 ? `${names[0]} added.` : `Added ${names.length} names to the group.`;
        if (controller.dispatch({ type: 'addPupils', groupId, pupils }, message)) setValue('');
      }}
    >
      <label class="field">
        <span>Add pupils</span>
        <textarea
          rows={3}
          value={value}
          autoComplete="off"
          spellcheck={false}
          aria-describedby="name-hint"
          onInput={(event) => setValue(event.currentTarget.value)}
        />
      </label>
      <p id="name-hint" class="hint">
        One per line, or separated by commas. Use first names, initials or nicknames only.
      </p>
      {fullName && (
        <p class="notice">“{fullName}” looks like a full name. A first name or initials is enough.</p>
      )}
      <button type="submit" class="primary">
        Add to group
      </button>
    </form>
  );
}
