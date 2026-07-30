import logoUrl from '../../art/logo-640_640.png'

export function BrandLogo() {
  return (
    <div className="brand-logo" aria-label="Copperplate">
      <img src={logoUrl} alt="" />
    </div>
  )
}
