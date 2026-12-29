interface BrandLogoProps {
  className?: string;
}

/** Logo bho: nas duas versões da homepage; o CSS mostra a certa para o tema. */
export const BrandLogo: React.FC<BrandLogoProps> = ({ className = "h-8" }) => (
  <span className={`inline-flex items-center ${className}`}>
    <img src={`${import.meta.env.BASE_URL}marca/logo-roxo.png`} width={105} height={32} alt="" className="h-full w-auto logo-roxo" />
    <img src={`${import.meta.env.BASE_URL}marca/logo-branco.png`} width={89} height={32} alt="" className="h-full w-auto logo-branco" />
  </span>
);
