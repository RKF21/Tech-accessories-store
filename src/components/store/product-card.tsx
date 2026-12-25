import Image from "next/image";
import Link from "next/link";

import { formatMoney, type DemoProduct } from "@/lib/demo-products";
import AddToCartButton from "@/components/store/add-to-cart-button";

type DatabaseProduct = {
  id: string;
  name: string;
  slug: string;
  summary: string | null;
  priceTk: number;
  stockQuantity: number;
  image?: { src: string; alt: string } | null;
  category: {
    name: string;
    slug: string;
  };
};

type ProductCardProps = {
  product: DemoProduct | DatabaseProduct;
};

export default function ProductCard({ product }: ProductCardProps) {
  const isDatabaseProduct = "stockQuantity" in product;

  const category = isDatabaseProduct ? product.category.name : product.category;

  const description = isDatabaseProduct
    ? product.summary || "A thoughtfully selected tech accessory."
    : product.description;

  const inStock = isDatabaseProduct ? product.stockQuantity > 0 : true;

  const visualClass =
    !isDatabaseProduct && product.visual ? `product-art--${product.visual}` : "";

  return (
    <article className="product-card">
      {isDatabaseProduct && product.image ? (
        <Link
          href={`/products/${product.slug}`}
          tabIndex={-1}
          aria-hidden="true"
          className="product-photo"
        >
          <Image
            src={product.image.src}
            alt=""
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
          />
        </Link>
      ) : (
        <div className={`product-art min-h-[220px] ${visualClass}`} aria-hidden="true">
          <span className="art-orbit" />
          <span className="art-device" />
          <span className="art-detail" />
          <span className="art-caption">
            {isDatabaseProduct ? "NEXORA / PRODUCT" : "DESIGN STUDY / 001"}
          </span>
        </div>
      )}

      <div className="product-info">
        <p className="eyebrow">{category}</p>

        <h3>
          {isDatabaseProduct ? (
            <Link className="product-title-link" href={`/products/${product.slug}`}>
              {product.name}
            </Link>
          ) : (
            product.name
          )}
        </h3>

        <p className="product-description">{description}</p>

        <div className="product-bottom">
          <span className="product-price">{formatMoney(product.priceTk)}</span>

          <span className="demo-tag">
            {isDatabaseProduct ? (inStock ? "IN STOCK" : "OUT OF STOCK") : "DEMO"}
          </span>
        </div>
        {isDatabaseProduct && (
          <AddToCartButton
            productId={product.id}
            disabled={!inStock}
            className="product-card-add-button"
          />
        )}
      </div>
    </article>
  );
}
