type BrandMarkProps = {
  size?: number;
  className?: string;
};

export function BrandMark({ size = 18, className }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M76 24.5C62.3414 24.5 49.2421 29.9259 39.584 39.584C29.9259 49.2421 24.5 62.3414 24.5 76H15.5C15.5 59.9544 21.8738 44.5657 33.2197 33.2197C44.5657 21.8738 59.9544 15.5 76 15.5V24.5Z" />
      <path d="M22 30V76H18V30H22Z" />
      <path d="M20 30C24.4183 30 28 26.4183 28 22C28 17.5817 24.4183 14 20 14C15.5817 14 12 17.5817 12 22C12 26.4183 15.5817 30 20 30Z" />
      <path d="M32 64H8V88H32V64Z" />
      <path d="M88 8H64V32H88V8Z" />
    </svg>
  );
}

