export function ContentDialog() {
  return (
    <>
      <dialog
        className="content-dialog"
        id="content-dialog"
        aria-labelledby="dialog-title"
      >
        <button
          className="icon-button dialog-close"
          data-close=""
          aria-label="Close dialog"
        >
          <svg aria-hidden="true">
            <use href="#i-close"></use>
          </svg>
        </button>
        <div id="dialog-content"></div>
      </dialog>
    </>
  );
}
