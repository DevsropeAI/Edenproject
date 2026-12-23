import 'package:flutter_test/flutter_test.dart';
import 'package:eden_frontend/features/home/presentation/screens/contractor_shop_screen.dart';

void main() {
  const material = ShopMaterial({
    'id': 'material-1',
    'name': 'Outdoor Pavers',
    'brand': 'Unilock',
    'supplier': 'Quality Materials',
    'slug': 'quality-materials',
    'category': 'Hardscaping',
    'description': 'Concrete driveway paving',
    'priceCents': 1299,
    'unit': 'sq ft',
  });

  test('material price uses CAD and correct unit', () {
    expect(material.price, 'CA\$12.99 / sq ft');
  });

  test('zero price displays contact for price', () {
    const item = ShopMaterial({'priceCents': 0});
    expect(item.price, 'Contact for price');
  });

  test('brand search is case insensitive', () {
    expect(material.matches('UNILOCK'), isTrue);
    expect(material.matches('unilock'), isTrue);
    expect(material.brandKey, 'unilock');
  });

  test('search includes category, supplier and description', () {
    expect(material.matches('hardscaping'), isTrue);
    expect(material.matches('Quality Materials'), isTrue);
    expect(material.matches('driveway'), isTrue);
    expect(material.matches('nonexistent'), isFalse);
  });

  test('material retains its own supplier profile slug', () {
    expect(material.slug, 'quality-materials');
  });

  test('untrusted external image URLs are rejected', () {
    const item = ShopMaterial({'imageUrl': 'https://example.com/image.jpg'});
    expect(item.image, isEmpty);
  });

  test('missing image returns empty value', () {
    expect(material.image, isEmpty);
  });

  test('valid uploaded material image is resolved', () {
    final path = '/api/service-images/${List.filled(64, 'a').join()}.webp';
    final item = ShopMaterial({'imageUrl': path});
    expect(Uri.parse(item.image).path, path);
  });
}
