// Candidate SQL contract; owner must be server-derived. No public handler or DB binding.
export const queries=Object.freeze({
  setup:`INSERT INTO reflect_vault(owner,vault,epoch,wrap_iv,wrapped_key) VALUES(?,?,1,?,?) ON CONFLICT(owner) DO NOTHING`,
  create:`INSERT INTO reflect_entry(owner,entry,revision,iv,ciphertext) SELECT ?,?,?,?,? WHERE ?=0 ON CONFLICT(owner,entry) DO NOTHING`,
  update:`UPDATE reflect_entry SET revision=?,iv=?,ciphertext=? WHERE owner=? AND entry=? AND deleted=0 AND revision=? AND revision<?`,
  read:`SELECT revision,iv,ciphertext FROM reflect_entry WHERE owner=? AND entry=? AND deleted=0`,
  remove:`UPDATE reflect_entry SET deleted=1,iv=NULL,ciphertext=NULL WHERE owner=? AND entry=? AND revision=? AND deleted=0`,
  export:`SELECT entry,revision,iv,ciphertext FROM reflect_entry WHERE owner=? AND deleted=0 AND entry>? ORDER BY entry LIMIT ?`
});
